// Outbound email boundary. Production sending (Google Workspace, ADR-013) arrives in M6 and needs owner
// authorization; until then only the in-memory mailer exists and production startup fails closed.
export interface Mail { to: string; template: 'otp' | 'admin-otp'; vars: Record<string, string> }
export interface Mailer { send(mail: Mail): Promise<void> }

export class MemoryMailer implements Mailer {
  readonly sent: Mail[] = [];
  async send(mail: Mail) { this.sent.push(mail); }
  last(to: string) { return [...this.sent].reverse().find(m => m.to === to); }
}
