// Outbound email boundary. Production sends through Resend (owner authorised real sending on 2026-11-30);
// tests use MemoryMailer, local development ConsoleMailer. Templates are plain Vietnamese, no tracking pixels.
export interface Mail { to: string; template: 'otp' | 'admin-otp'; vars: Record<string, string> }
export interface Mailer { send(mail: Mail): Promise<void> }

export class MemoryMailer implements Mailer {
  readonly sent: Mail[] = [];
  async send(mail: Mail) { this.sent.push(mail); }
  last(to: string) { return [...this.sent].reverse().find(m => m.to === to); }
}

/** Local development only (config.ts refuses it in production): prints codes to the API's own terminal. */
export class ConsoleMailer implements Mailer {
  async send(mail: Mail) { process.stderr.write(`[dev mail] to=${mail.to} template=${mail.template} code=${mail.vars.code ?? ''}\n`); }
}

export interface Rendered { subject: string; text: string; html: string }
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Renders a template. The code is the only variable and must be six digits; anything else is refused. */
export function render(mail: Mail, otpMinutes = 10): Rendered {
  const code = mail.vars.code ?? '';
  if (!/^\d{6}$/.test(code)) throw new Error('mail: code must be six digits');
  const admin = mail.template === 'admin-otp';
  const subject = admin ? 'Mã đăng nhập trang quản trị Vioi' : 'Mã đăng nhập Vioi của bạn';
  const lead = admin ? 'Mã đăng nhập trang quản trị Vioi của bạn là:' : 'Mã đăng nhập Vioi của bạn là:';
  const tail = `Mã có hiệu lực trong ${otpMinutes} phút và chỉ dùng được một lần. Nếu bạn không yêu cầu mã này, cứ bỏ qua thư; tài khoản của bạn vẫn an toàn.`;
  const text = `${lead}\n\n${code}\n\n${tail}\n\nVioi không bao giờ hỏi mã này qua điện thoại hay tin nhắn.\n\n— Vioi · vioi.app`;
  const html = `<!doctype html><html lang="vi"><body style="margin:0;background:#f6f5f0;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1d2a22">
<div style="max-width:480px;margin:0 auto;padding:32px 24px">
<p style="font-size:16px;line-height:1.5;margin:0 0 16px">${esc(lead)}</p>
<p style="font-size:32px;letter-spacing:6px;font-weight:600;margin:0 0 16px;font-variant-numeric:tabular-nums">${esc(code)}</p>
<p style="font-size:14px;line-height:1.6;color:#4b5a51;margin:0 0 16px">${esc(tail)}</p>
<p style="font-size:14px;line-height:1.6;color:#4b5a51;margin:0 0 24px">Vioi không bao giờ hỏi mã này qua điện thoại hay tin nhắn.</p>
<p style="font-size:13px;color:#7a867e;margin:0">Vioi · <a href="https://vioi.app" style="color:#7a867e">vioi.app</a></p>
</div></body></html>`;
  return { subject, text, html };
}

export interface ResendOptions { apiKey: string; from: string; replyTo: string | null; otpMinutes?: number; fetch?: typeof fetch; timeoutMs?: number }

/** Sends through the Resend HTTP API. Errors carry the status only: never the key, the recipient or the body. */
export class ResendMailer implements Mailer {
  private readonly o: ResendOptions;
  constructor(o: ResendOptions) { this.o = o; }
  async send(mail: Mail) {
    const r = render(mail, this.o.otpMinutes);
    const res = await (this.o.fetch ?? fetch)('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${this.o.apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: this.o.from, to: [mail.to], subject: r.subject, text: r.text, html: r.html, ...(this.o.replyTo ? { reply_to: this.o.replyTo } : {}) }),
      signal: AbortSignal.timeout(this.o.timeoutMs ?? 8000),
    });
    if (!res.ok) throw new Error(`resend: HTTP ${res.status}`);
  }
}
