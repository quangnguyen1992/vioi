// Template + variables -> subject, HTML, plain text, sender and headers. Pure and synchronous.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { ORIGIN } from './brand.ts';
import { layout } from './layout.ts';
import { senderFor, SENDER_MAP, type SenderMap } from './senders.ts';
import { isTemplateId, TEMPLATES, type Category, type TemplateId } from './templates.ts';
import { validateVars } from './vars.ts';

/** A policy violation (missing consent or unsubscribe link). Permanent: retrying cannot fix it. */
export class EmailPolicyError extends Error { constructor(msg: string) { super(msg); this.name = 'EmailPolicyError'; } }

export interface RenderOptions {
  /** Marketing only: the caller has just verified the recipient's consent (the outbox worker does this in the database). */
  marketingConsent?: boolean;
  /** Marketing only: personal HMAC-signed unsubscribe link. Required, and ignored for other categories. */
  unsubscribeUrl?: string;
  senders?: SenderMap;
}
export interface RenderedEmail {
  template: TemplateId; category: Category; subject: string; preheader: string; html: string; text: string;
  from: string; replyTo: string; headers: Record<string, string>;
}

export function renderEmail(template: string, vars: unknown, opts: RenderOptions = {}): RenderedEmail {
  if (!isTemplateId(template)) throw new EmailPolicyError('unknown template');
  const def = TEMPLATES[template];
  const v = validateVars(def.spec, vars);
  const marketing = def.category === 'marketing';
  if (marketing) {
    if (opts.marketingConsent !== true) throw new EmailPolicyError('marketing mail requires verified consent');
    if (!opts.unsubscribeUrl || !unsubscribeUrlOk(opts.unsubscribeUrl)) throw new EmailPolicyError('marketing mail requires an unsubscribe link');
  }
  const unsubscribeUrl = marketing ? opts.unsubscribeUrl : undefined;
  const { html, text } = layout({ lang: 'vi', title: def.subject, heading: def.heading, preheader: def.preheader, blocks: def.blocks(v), reason: def.reason, unsubscribeUrl });
  const s = senderFor(template, opts.senders ?? SENDER_MAP);
  const headers: Record<string, string> = unsubscribeUrl
    ? { 'List-Unsubscribe': `<${unsubscribeUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : {};
  if (/[\r\n]/.test(def.subject) || /[\r\n<>]/.test(unsubscribeUrl ?? '')) throw new EmailPolicyError('unsafe header value');
  return { template, category: def.category, subject: def.subject, preheader: def.preheader, html, text, from: s.from, replyTo: s.replyTo, headers };
}

// ---------- unsubscribe links ----------
const b64 = (b: Buffer | string) => Buffer.from(b).toString('base64url');
const mac = (secret: string, email: string) => createHmac('sha256', secret).update(`vioi:unsubscribe:v1:${email}`).digest();
const unsubscribeUrlOk = (u: string) => u.startsWith(`${ORIGIN}/v1/email/unsubscribe?t=`) && !/[\s<>"']/.test(u);

export function unsubscribeToken(secret: string, email: string): string {
  const e = email.trim().toLowerCase();
  return `${b64(e)}.${b64(mac(secret, e))}`;
}
export function unsubscribeLink(secret: string, email: string): string {
  return `${ORIGIN}/v1/email/unsubscribe?t=${unsubscribeToken(secret, email)}`;
}
/** Returns the address when the token is genuine, otherwise null. No expiry: an unsubscribe link must keep working. */
export function verifyUnsubscribeToken(secret: string, token: string): string | null {
  const m = /^([A-Za-z0-9_-]{1,400})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!m) return null;
  const email = Buffer.from(m[1]!, 'base64url').toString('utf8');
  if (b64(email) !== m[1] || email !== email.toLowerCase()) return null;
  const want = mac(secret, email), got = Buffer.from(m[2]!, 'base64url');
  return got.length === want.length && timingSafeEqual(got, want) ? email : null;
}
