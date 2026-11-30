// Producer side of the outbox: validates the variables up front (a bad message is refused at the call site, not
// discovered by the worker), then queues through mail_enqueue() (0011), which is idempotent on `key`.
import type { Q } from '../db.ts';
import { isTemplateId, TEMPLATES, type TemplateId } from './templates.ts';
import { EmailPolicyError } from './render.ts';
import { validateVars } from './vars.ts';

export const RECIPIENT = /^[^@\s<>,;"]{1,64}@[^@\s<>,;"]+\.[^@\s<>,;"]{2,}$/;
/** Templates that only the database may queue (they carry a secret it generates). */
export const DB_ONLY: readonly TemplateId[] = ['otp', 'admin-otp', 'recovery'];
const TTL: Record<string, number> = { security: 3600, transactional: 86400, marketing: 86400 };

export interface EnqueueInput { to: string; template: TemplateId; vars: Record<string, string>; key: string; ttlSeconds?: number }

/**
 * Queues one message. Returns the outbox id, or null when a marketing message was not queued because the
 * recipient has not consented. Repeating the same `key` returns the same id and queues nothing new.
 * Choose keys that name the event, e.g. `budget:<budgetId>:2026-11:80` or `invite:<inviteId>`.
 */
export async function enqueueEmail(q: Q, m: EnqueueInput): Promise<string | null> {
  if (!isTemplateId(m.template) || DB_ONLY.includes(m.template)) throw new EmailPolicyError('template cannot be queued here');
  if (!RECIPIENT.test(m.to) || m.to.length > 254) throw new EmailPolicyError('invalid recipient');
  const vars = validateVars(TEMPLATES[m.template].spec, m.vars);
  const ttl = m.ttlSeconds ?? TTL[TEMPLATES[m.template].category]!;
  const [r] = await q.query<{ id: string | null }>('select mail_enqueue($1,$2,$3::jsonb,$4,$5) as id', [m.to, m.template, JSON.stringify(vars), m.key, ttl]);
  return r?.id == null ? null : String(r.id);
}
