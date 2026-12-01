// Public website forms (waitlist, contact). Unauthenticated: strict schemas, own rate-limit bucket (per IP and
// per address), a honeypot field, and a uniform { ok: true } reply so nothing reveals whether an address was
// already stored. Nothing is mailed. The address and message are never logged.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Database } from '../db.ts';
import { enqueueEmail } from '../email/queue.ts';

/** Where new-application notices go (owner's request, 2026-12-01). */
// control, bidi, zero-width and separator characters: refused in names and notes (they end up in mail and the CRM)
const BAD_TEXT = /[\p{Cc}\u200b-\u200f\u202a-\u202e\u2066-\u2069\u2028\u2029\ufeff]/u;
export const RECRUIT_INBOX = 'hello@vioi.app';

export const CONSENT_VERSION = '2026-12';
const NAME = { type: 'string', minLength: 1, maxLength: 120 } as const;
const LOCALE = { enum: ['vi', 'en'] } as const;
const CONSENT = { const: true } as const;
const HONEYPOT = { type: 'string', maxLength: 200 } as const;

export function siteRoutes(app: FastifyInstance, { db, email: EMAIL, rate, applyRate, jobs = {} }: {
  db: Database; email: string; rate: (req: FastifyRequest, email: string) => void | Promise<void>;
  /** Site-wide cap on applications per hour, so a rotating-address flood cannot fill hello@ or the mail queue. */
  applyRate?: () => Promise<void>;
  /** Published openings, slug -> title (or a function, re-read per request). Applications to anything else are refused. */
  jobs?: Readonly<Record<string, string>> | (() => Readonly<Record<string, string>>);
}) {
  const emailSchema = { type: 'string', maxLength: 254, pattern: EMAIL } as const;
  const store = (kind: 'waitlist' | 'contact', b: { email: string; name?: string; topic?: string; message?: string; locale?: 'vi' | 'en' }) =>
    db.tx(null, q => q.query('select site_submit($1,$2,$3,$4,$5,$6,$7,$8)',
      [kind, b.email.trim().toLowerCase(), b.name ?? null, b.topic ?? null, b.message ?? null, b.locale ?? 'vi', CONSENT_VERSION, true]));

  app.post('/v1/site/waitlist', {
    schema: { body: { type: 'object', additionalProperties: false, required: ['email', 'consent'], properties: {
      email: emailSchema, locale: LOCALE, consent: CONSENT, website: HONEYPOT } } },
  }, async req => {
    const b = req.body as { email: string; locale?: 'vi' | 'en'; website?: string };
    if (b.website) return { ok: true };   // bots fill the hidden field: pretend success, store nothing
    await rate(req, b.email.trim().toLowerCase());
    await store('waitlist', b);
    return { ok: true };
  });

  app.post('/v1/site/contact', {
    schema: { body: { type: 'object', additionalProperties: false, required: ['name', 'email', 'topic', 'message', 'consent'], properties: {
      name: NAME, email: emailSchema, topic: { enum: ['support', 'privacy', 'business', 'press', 'other'] },
      message: { type: 'string', minLength: 1, maxLength: 4000 }, locale: LOCALE, consent: CONSENT, website: HONEYPOT } } },
  }, async req => {
    const b = req.body as { name: string; email: string; topic: string; message: string; locale?: 'vi' | 'en'; website?: string };
    if (b.website) return { ok: true };
    await rate(req, b.email.trim().toLowerCase());
    await store('contact', b);
    return { ok: true };
  });

  // Job applications (0015). The CV is a link (Drive, Dropbox, LinkedIn...), never an upload. A repeat within 24h for
  // the same role answers the same way and queues nothing. Both mails go into the outbox in the same transaction.
  app.post('/v1/site/apply', {
    schema: { body: { type: 'object', additionalProperties: false, required: ['job', 'name', 'email', 'cvUrl', 'consent'], properties: {
      job: { type: 'string', minLength: 1, maxLength: 60, pattern: '^[a-z0-9]+(-[a-z0-9]+)*$' }, name: NAME, email: emailSchema,
      phone: { type: 'string', maxLength: 20, pattern: '^$|^[0-9 +().-]{8,20}$' },
      cvUrl: { type: 'string', minLength: 12, maxLength: 500, pattern: '^https://[^\\s<>"\']+$' },
      note: { type: 'string', maxLength: 3000 }, locale: LOCALE, consent: CONSENT, website: HONEYPOT } } },
  }, async (req, reply) => {
    const b = req.body as { job: string; name: string; email: string; phone?: string; cvUrl: string; note?: string; locale?: 'vi' | 'en'; website?: string };
    if (b.website) return { ok: true };
    const open = typeof jobs === 'function' ? jobs() : jobs;
    const title = Object.hasOwn(open, b.job) ? open[b.job] : undefined;
    if (!title) return reply.code(404).send({ error: 'unknown_job' });
    const email = b.email.trim().toLowerCase(), name = b.name.trim();
    if (!name || BAD_TEXT.test(name) || BAD_TEXT.test(b.note?.replace(/[\r\n\t]/g, '') ?? '') || BAD_TEXT.test(b.cvUrl) || BAD_TEXT.test(b.phone ?? '')) return reply.code(400).send({ error: 'invalid_text' });
    await rate(req, email);
    await applyRate?.();
    await db.tx(null, async q => {
      const [r] = await q.query<{ ref: string | null }>('select job_apply($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as ref',
        [b.job, title, name, email, b.phone ?? null, b.cvUrl.trim(), b.note ?? null, b.locale ?? 'vi', CONSENT_VERSION, true]);
      if (!r?.ref) return;   // duplicate within 24h
      const vars = { name: name.slice(0, 60).trim(), ref: r.ref, job: title };
      await enqueueEmail(q, { to: email, template: 'apply-received', vars, key: `apply:${r.ref}:received` });
      await enqueueEmail(q, { to: RECRUIT_INBOX, template: 'apply-new', vars: { ...vars, name: name.slice(0, 120).trim() }, key: `apply:${r.ref}:new` });
    });
    return { ok: true };
  });
}
