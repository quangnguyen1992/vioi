// Minute-cron work for job applications (0015), run as the runtime role:
//   1. follow-up: applications 3 days old and still undecided get one 'apply-followup' mail;
//   2. VNIS CRM sync: pending applications are posted to the CRM's public ATS endpoint
//      (POST {VNIS_CRM_URL}/api/v2/public-jobs/apply, multipart, header X-VNIS-API-KEY). Off unless both the URL and the
//      key are configured (fail closed). Network/5xx errors retry (5 attempts); 401/403 release the claim uncounted and stop the tick; 400/404 stop at once;
//   3. retention: applications older than 12 months are deleted.
// Nothing personal is logged: results are counts and short error codes.
import type { Database } from './db.ts';
import { enqueueEmail } from './email/queue.ts';
import { EmailPolicyError } from './email/render.ts';
import { EmailValidationError } from './email/vars.ts';
import { CONSENT_VERSION } from './routes/site.ts';

export interface CrmSettings { url: string; key: string }
export interface JobsTickResult { followups: number; synced: number; failed: number; retry: number; purged: number; crm: 'off' | 'on' }

/** Consent wording sent to the CRM with each application; it matches the apply form on vioi.app. */
export const CRM_CONSENT_TEXT = 'Tôi đồng ý để Vioi (VNIS Group) lưu hồ sơ tối đa 12 tháng, chuyển sang hệ thống tuyển dụng của VNIS Group và gửi email về hồ sơ này.';

/** Reads VNIS_CRM_URL / VNIS_CRM_ATS_KEY. Returns null (sync off) unless both are present and the URL is https. */
export function crmSettings(env: Record<string, string | undefined>): CrmSettings | null {
  const url = env.VNIS_CRM_URL?.trim(), key = env.VNIS_CRM_ATS_KEY?.trim();
  if (!url || !key) return null;
  let u: URL; try { u = new URL(url); } catch { return null; }
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname))) return null;
  return { url: u.origin, key };
}

interface Claimed { id: string; ref: string; job_slug: string; job_title: string; name: string; email: string; phone: string | null; cv_url: string; note: string | null; locale: string }

function isLinkedIn(u: string) {
  try { const h = new URL(u).hostname.toLowerCase(); return h === 'linkedin.com' || h.endsWith('.linkedin.com'); } catch { return false; }
}

export function crmForm(a: Claimed): FormData {
  const f = new FormData();
  f.set('public_token', '');
  f.set('full_name', a.name);
  f.set('email', a.email);
  if (a.phone) f.set('phone', a.phone);
  if (isLinkedIn(a.cv_url)) f.set('linkedin_url', a.cv_url);
  f.set('cover_note', [`Nguồn: vioi.app (mã hồ sơ ${a.ref})`, `Vị trí: ${a.job_title}`, `CV: ${a.cv_url}`, ...(a.note ? ['', a.note] : [])].join('\n').slice(0, 8000));
  f.set('language', a.locale === 'en' ? 'en' : 'vi');
  f.set('desired_position', `Vioi – ${a.job_title}`.slice(0, 190));
  f.set('consent', 'true');
  f.set('consent_text', `${CRM_CONSENT_TEXT} (phiên bản ${CONSENT_VERSION})`);
  return f;
}

type PushResult = { ok: boolean; ref: string | null; error: string; retry: boolean | null };
async function pushOne(crm: CrmSettings, a: Claimed, fetchFn: typeof fetch): Promise<PushResult> {
  let res: Response;
  try {
    res = await fetchFn(`${crm.url}/api/v2/public-jobs/apply`, { method: 'POST', headers: { 'X-VNIS-API-KEY': crm.key }, body: crmForm(a), signal: AbortSignal.timeout(10_000), redirect: 'error' });
  } catch { return { ok: false, ref: null, error: 'network', retry: true }; }
  if (res.ok) {
    const j = await res.json().catch(() => null) as { ok?: boolean; candidate_code?: unknown; duplicate?: boolean } | null;
    if (j?.ok) return { ok: true, ref: typeof j.candidate_code === 'string' ? j.candidate_code : null, error: '', retry: false };
    return { ok: false, ref: null, error: `http ${res.status} bad body`, retry: true };
  }
  // 401/403: our key is wrong or rotated. Not the application's fault, so release it uncounted (retry: null) and stop the tick.
  if (res.status === 401 || res.status === 403) return { ok: false, ref: null, error: `http ${res.status}`, retry: null };
  return { ok: false, ref: null, error: `http ${res.status}`, retry: res.status === 429 || res.status >= 500 };
}

export async function runJobsTick(db: Database, opts: { crm?: CrmSettings | null; fetch?: typeof fetch } = {}): Promise<JobsTickResult> {
  const out: JobsTickResult = { followups: 0, synced: 0, failed: 0, retry: 0, purged: 0, crm: opts.crm ? 'on' : 'off' };
  // 1. follow-ups (marking and queueing commit together)
  out.followups = await db.tx(null, async q => {
    const due = await q.query<{ ref: string; name: string; email: string; job_title: string }>('select * from job_followups_due(20)');
    let n = 0;
    for (const a of due) {
      // a savepoint per mail: one recipient over the per-address cap (P0429) must not roll back the whole batch
      await q.query('savepoint followup');
      try {
        await enqueueEmail(q, { to: a.email, template: 'apply-followup', key: `apply:${a.ref}:d3`, vars: { name: a.name.slice(0, 60).trim(), ref: a.ref, job: a.job_title } });
        await q.query('release savepoint followup');
        n++;
      } catch (e) {   // unusable name or address, or too much mail to that address: skip, stay marked
        if (!(e instanceof EmailValidationError || e instanceof EmailPolicyError || (e as { code?: unknown })?.code === 'P0429')) throw e;
        await q.query('rollback to savepoint followup');
      }
    }
    return n;
  });
  // 2. CRM sync
  if (opts.crm) {
    const claimed = await db.tx(null, q => q.query<Claimed>('select * from job_crm_claim(5)'));
    let auth: string | null = null;
    for (const a of claimed) {
      const r: PushResult = auth ? { ok: false, ref: null, error: auth, retry: null } : await pushOne(opts.crm, a, opts.fetch ?? fetch);
      if (r.retry === null) auth = r.error;
      const [d] = await db.tx(null, q => q.query<{ s: string }>('select job_crm_done($1,$2,$3,$4,$5) s', [a.id, r.ok, r.ref, r.error || null, r.retry]));
      if (d?.s === 'synced') out.synced++; else if (d?.s === 'failed') out.failed++; else if (d?.s === 'retry') out.retry++;
    }
  }
  // 3. retention
  out.purged = (await db.tx(null, q => q.query<{ n: number }>('select job_applications_purge() n')))[0]?.n ?? 0;
  return out;
}
