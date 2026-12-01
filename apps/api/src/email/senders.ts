// The one sender map: which @vioi.app address sends which template, and where replies go.
// Every address here must exist as a Google Workspace alias/group (see docs/EMAIL-SETUP.md) so replies are received.
import type { TemplateId } from './templates.ts';

export const SENDER_KEYS = ['hello', 'accounts', 'security', 'digest', 'support', 'billing'] as const;
export type SenderKey = typeof SENDER_KEYS[number];
export interface Sender { address: string; name: string; replyTo: string; templates: readonly TemplateId[] }
export type SenderMap = Record<SenderKey, Sender>;

export const SENDER_MAP: SenderMap = {
  hello:    { address: 'hello@vioi.app',    name: 'Vioi',            replyTo: 'hello@vioi.app',    templates: ['welcome', 'goal-met', 'apply-received', 'apply-new', 'apply-followup', 'apply-update'] },
  accounts: { address: 'accounts@vioi.app', name: 'Vioi Tài khoản',  replyTo: 'hello@vioi.app',    templates: ['group-invite', 'budget-warning', 'recurring-bill', 'repayment-reminder', 'settlement'] },
  security: { address: 'security@vioi.app', name: 'Vioi Bảo mật',    replyTo: 'security@vioi.app', templates: ['otp', 'admin-otp', 'new-login', 'revoked-session', 'recovery'] },
  digest:   { address: 'digest@vioi.app',   name: 'Vioi Tổng kết',   replyTo: 'hello@vioi.app',    templates: ['weekly-digest'] },
  support:  { address: 'support@vioi.app',  name: 'Vioi Hỗ trợ',     replyTo: 'support@vioi.app',  templates: ['ticket-received', 'support-reply'] },
  // reserved for trial, renewal and failed-payment mail (not implemented yet)
  billing:  { address: 'billing@vioi.app',  name: 'Vioi Thanh toán', replyTo: 'billing@vioi.app',  templates: [] },
};

const ADDRESS = /^[a-z0-9._-]{1,64}@vioi\.app$/;
const DISPLAY = /^[\p{L}\p{N} ._-]{1,40}$/u;   // no quotes, angle brackets, commas or control characters: cannot break a From header

export function assertSenderMap(map: SenderMap = SENDER_MAP): void {
  const seen = new Set<string>();
  for (const k of SENDER_KEYS) {
    const s = map[k];
    if (!s || !ADDRESS.test(s.address) || !ADDRESS.test(s.replyTo) || !DISPLAY.test(s.name)) throw new Error(`sender map: invalid entry ${k}`);
    for (const t of s.templates) { if (seen.has(t)) throw new Error(`sender map: ${t} mapped twice`); seen.add(t); }
  }
}

export function senderFor(template: TemplateId, map: SenderMap = SENDER_MAP): { key: SenderKey; from: string; replyTo: string } {
  for (const k of SENDER_KEYS) {
    const s = map[k];
    if (s.templates.includes(template)) return { key: k, from: `${s.name} <${s.address}>`, replyTo: s.replyTo };
  }
  throw new Error(`sender map: no sender for ${template}`);
}
