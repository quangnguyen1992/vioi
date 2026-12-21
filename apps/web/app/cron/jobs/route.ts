// Job applications, every 10 minutes (Vercel Cron, Authorization: Bearer $CRON_SECRET): day-3 follow-up mail,
// VNIS CRM sync (only when VNIS_CRM_URL and VNIS_CRM_ATS_KEY are both set) and 12-month retention. Then sends the
// queued mail. Replies with counts only.
import { timingSafeEqual } from 'node:crypto';
import { crmSettings, runJobsTick } from '@vioi/api';
import { api, drainMail, embedded } from '../../../lib/server/api.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function authorised(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) return false;
  const got = Buffer.from(req.headers.get('authorization') ?? ''), want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function GET(req: Request) {
  if (!embedded() || !authorised(req)) return Response.json({ error: 'not_found' }, { status: 404 });
  try {
    const { db } = await api();
    const jobs = await runJobsTick(db, { crm: crmSettings(process.env) });
    const mail = await drainMail();
    return Response.json({ ...jobs, mail });
  } catch (e) { console.error('cron jobs failed:', (e as Error).message); return Response.json({ error: 'unavailable' }, { status: 503 }); }
}
