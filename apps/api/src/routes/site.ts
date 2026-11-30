// Public website forms (waitlist, contact). Unauthenticated: strict schemas, own rate-limit bucket (per IP and
// per address), a honeypot field, and a uniform { ok: true } reply so nothing reveals whether an address was
// already stored. Nothing is mailed. The address and message are never logged.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Database } from '../db.ts';

export const CONSENT_VERSION = '2026-11';
const NAME = { type: 'string', minLength: 1, maxLength: 120 } as const;
const LOCALE = { enum: ['vi', 'en'] } as const;
const CONSENT = { const: true } as const;
const HONEYPOT = { type: 'string', maxLength: 200 } as const;

export function siteRoutes(app: FastifyInstance, { db, email: EMAIL, rate }: { db: Database; email: string; rate: (req: FastifyRequest, email: string) => void | Promise<void> }) {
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
}
