// Outbox drain. Runs as a separate database login that is a member of vioi_mailer only (never vioi_app):
// the API role can queue mail but never read a code, and the mailer can read queued mail but nothing else.
import type { PGlite, Transaction } from '@electric-sql/pglite';
import type pg from 'pg';
import { pgTypes } from './db.ts';
import type { Q } from './db.ts';
import { MailSendError, type Mail, type Mailer } from './mailer.ts';

export interface MailerDatabase { tx<T>(fn: (q: Q) => Promise<T>): Promise<T>; close(): Promise<void> }

const CHECK = `select pg_catalog.pg_has_role(current_user, 'vioi_mailer', 'MEMBER') as mailer,
  pg_catalog.pg_has_role(current_user, 'vioi_app', 'MEMBER') as app,
  (select r.rolsuper or r.rolbypassrls from pg_catalog.pg_roles r where r.rolname = current_user) as privileged`;
async function assertMailerSession(q: Q) {
  const [r] = await q.query<{ mailer: boolean; app: boolean; privileged: boolean }>(CHECK);
  if (!r || !r.mailer || r.app || r.privileged) throw new Error('mailer login must be a member of vioi_mailer only');
}

export function pgliteMailerDatabase(db: PGlite, login = 'vioi_mail_login'): MailerDatabase {
  if (!/^[a-z_][a-z0-9_]*$/.test(login)) throw new Error('invalid login role');
  return {
    tx: <T>(fn: (q: Q) => Promise<T>) => db.transaction(async (t: Transaction) => {
      const q: Q = { query: async <R>(sql: string, params?: unknown[]) => (await t.query<R>(sql, params)).rows };
      await t.exec(`set local session authorization ${login}`);
      await assertMailerSession(q);
      return fn(q);
    }) as Promise<T>,
    close: () => db.close(),
  };
}

export function pgMailerDatabase(pool: pg.Pool): MailerDatabase {
  const checked = new WeakSet<object>();
  return {
    async tx<T>(fn: (q: Q) => Promise<T>) {
      const client = await pool.connect();
      try {
        const q: Q = { query: async <R>(sql: string, params?: unknown[]) => (await client.query({ text: sql, values: params as unknown[], types: pgTypes })).rows as R[] };
        if (!checked.has(client)) { await assertMailerSession(q); checked.add(client); }
        await client.query('begin');
        const out = await fn(q);
        await client.query('commit');
        return out;
      } catch (e) { await client.query('rollback').catch(() => undefined); throw e; }
      finally { client.release(); }
    },
    close: () => pool.end(),
  };
}

export async function createPgliteMailerLogin(db: PGlite, login = 'vioi_mail_login') {
  await db.exec(`create role ${login} login in role vioi_mailer`);
}

/** Coarse, value-free reason stored with a failed row (never a recipient, key, body or provider message). */
function reasonOf(e: unknown): { text: string; retry: boolean } {
  if (e instanceof MailSendError) return { text: e.message, retry: e.retryable };
  return { text: 'send_failed', retry: true };
}

/**
 * Claims due mail (0011: expired, exhausted and unconsented rows are dead-lettered by the claim itself), sends it,
 * marks it sent (erasing the payload) or failed. A failure retries with backoff (15 s * 4^(attempt-1), max 1 h) up
 * to 5 attempts; a permanent failure dead-letters at once. The Resend Idempotency-Key is stable per row, so a
 * crash between sending and marking cannot deliver twice. Dead letters keep to_email, template and last_error only.
 */
export async function drainOutbox(db: MailerDatabase, mailer: Mailer, limit = 50): Promise<{ sent: number; failed: number; retried: number; dead: number }> {
  const rows = await db.tx(q => q.query<{ id: string; to_email: string; template: Mail['template']; category: string; vars: Record<string, string> | null }>(
    'select * from mail_outbox_claim($1)', [limit]));
  const done: string[] = [], fails: { id: string; text: string; retry: boolean }[] = [];
  for (const r of rows) {
    try {
      await mailer.send({ to: r.to_email, template: r.template, vars: r.vars ?? {}, idempotencyKey: `vioi-mail-${r.id}`, consentVerified: r.category === 'marketing' });
      done.push(String(r.id));
    } catch (e) { fails.push({ id: String(r.id), ...reasonOf(e) }); }
  }
  if (done.length) await db.tx(q => q.query('select mail_outbox_sent($1::bigint[])', [done]));
  let retried = 0, dead = 0;
  for (const f of fails) {
    const [o] = await db.tx(q => q.query<{ s: string }>('select mail_outbox_fail($1::bigint,$2,$3) s', [f.id, f.text, f.retry]));
    if (o?.s === 'retry') retried++; else if (o?.s === 'dead') dead++;
  }
  return { sent: done.length, failed: fails.length, retried, dead };
}
