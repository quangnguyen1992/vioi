// Outbox drain. Runs as a separate database login that is a member of vioi_mailer only (never vioi_app):
// the API role can queue mail but never read a code, and the mailer can read queued mail but nothing else.
import type { PGlite, Transaction } from '@electric-sql/pglite';
import type pg from 'pg';
import { pgTypes } from './db.ts';
import type { Q } from './db.ts';
import type { Mail, Mailer } from './mailer.ts';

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

/**
 * Claims queued mail, sends it, then marks it sent (erasing the code). A send failure leaves the row claimed;
 * it is retried after the claim expires (5 min) and dropped after 15 min, when the code is useless anyway.
 */
export async function drainOutbox(db: MailerDatabase, mailer: Mailer, limit = 50): Promise<{ sent: number; failed: number }> {
  const rows = await db.tx(q => q.query<{ id: string; to_email: string; template: Mail['template']; vars: Record<string, string> }>(
    'select * from mail_outbox_claim($1)', [limit]));
  const done: string[] = []; let failed = 0;
  for (const r of rows) {
    try { await mailer.send({ to: r.to_email, template: r.template, vars: r.vars ?? {} }); done.push(String(r.id)); }
    catch { failed++; }
  }
  if (done.length) await db.tx(q => q.query('select mail_outbox_sent($1::bigint[])', [done]));
  return { sent: done.length, failed };
}
