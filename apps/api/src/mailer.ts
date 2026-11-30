// Outbound email boundary. Production sends through Resend (owner authorised real sending on 2026-11-30);
// tests use MemoryMailer, local development ConsoleMailer. Templates live in ./email (typed, validated, no tracking pixels).
import { renderEmail, unsubscribeLink, EmailPolicyError } from './email/render.ts';
import { EmailValidationError } from './email/vars.ts';
import type { SenderMap } from './email/senders.ts';
import type { TemplateId } from './email/templates.ts';

export interface Mail {
  to: string; template: TemplateId; vars: Record<string, string>;
  /** Stable per outbox row; sent to Resend as Idempotency-Key so a retry after a crash cannot deliver twice. */
  idempotencyKey?: string;
  /** Set only by the outbox worker for rows it has just claimed after the database re-checked marketing consent. */
  consentVerified?: boolean;
}
export interface Mailer { send(mail: Mail): Promise<void> }

/** A send failure. `retryable` false = permanent (bad request, policy, validation): the worker dead-letters it. */
export class MailSendError extends Error {
  readonly retryable: boolean;
  constructor(message: string, retryable: boolean) { super(message); this.name = 'MailSendError'; this.retryable = retryable; }
}

export class MemoryMailer implements Mailer {
  readonly sent: Mail[] = [];
  async send(mail: Mail) { this.sent.push(mail); }
  last(to: string) { return [...this.sent].reverse().find(m => m.to === to); }
}

/** Local development only (config.ts refuses it in production): prints sign-in codes to the API's own terminal. */
export class ConsoleMailer implements Mailer {
  async send(mail: Mail) { process.stderr.write(`[dev mail] to=${mail.to} template=${mail.template}${mail.vars.code ? ` code=${mail.vars.code}` : ''}\n`); }
}

export interface Rendered { subject: string; text: string; html: string }

/** Renders a template to subject, text and HTML. Variables are validated; anything malformed is refused. */
export function render(mail: Mail, otpMinutes = 10, unsubscribeUrl?: string): Rendered {
  const vars = { ...mail.vars };
  if ('code' in vars && vars.minutes === undefined) vars.minutes = String(otpMinutes);
  const r = renderEmail(mail.template, vars, { marketingConsent: mail.consentVerified, unsubscribeUrl });
  return { subject: r.subject, text: r.text, html: r.html };
}

export interface ResendOptions {
  apiKey: string; from: string; replyTo: string | null; otpMinutes?: number; fetch?: typeof fetch; timeoutMs?: number;
  /** When set, From and Reply-To come from the sender map per template (otherwise `from`/`replyTo` apply to every mail). */
  senders?: SenderMap | null;
  /** HMAC secret for marketing unsubscribe links; without it marketing mail is refused. */
  unsubscribeSecret?: string | null;
}

/** Sends through the Resend HTTP API. Errors carry the status only: never the key, the recipient or the body. */
export class ResendMailer implements Mailer {
  private readonly o: ResendOptions;
  constructor(o: ResendOptions) { this.o = o; }
  async send(mail: Mail) {
    let r: ReturnType<typeof renderEmail>;
    try {
      const vars = { ...mail.vars };
      if ('code' in vars && vars.minutes === undefined && this.o.otpMinutes) vars.minutes = String(this.o.otpMinutes);
      r = renderEmail(mail.template, vars, {
        marketingConsent: mail.consentVerified, senders: this.o.senders ?? undefined,
        unsubscribeUrl: this.o.unsubscribeSecret ? unsubscribeLink(this.o.unsubscribeSecret, mail.to) : undefined,
      });
    } catch (e) {
      if (e instanceof EmailValidationError || e instanceof EmailPolicyError) throw new MailSendError(`render: ${e.name}`, false);
      throw e;
    }
    const legacy = !this.o.senders;
    const from = legacy ? this.o.from : r.from, replyTo = legacy ? this.o.replyTo : r.replyTo;
    let res: Response;
    try {
      res = await (this.o.fetch ?? fetch)('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: `Bearer ${this.o.apiKey}`, 'content-type': 'application/json', ...(mail.idempotencyKey ? { 'idempotency-key': mail.idempotencyKey } : {}) },
        body: JSON.stringify({ from, to: [mail.to], subject: r.subject, text: r.text, html: r.html,
          ...(replyTo ? { reply_to: replyTo } : {}), ...(Object.keys(r.headers).length ? { headers: r.headers } : {}) }),
        signal: AbortSignal.timeout(this.o.timeoutMs ?? 8000),
      });
    } catch (e) { throw new MailSendError((e as Error)?.name === 'TimeoutError' ? 'resend: timeout' : 'resend: network', true); }
    if (!res.ok) throw new MailSendError(`resend: HTTP ${res.status}`, res.status === 408 || res.status === 429 || res.status >= 500);
  }
}
