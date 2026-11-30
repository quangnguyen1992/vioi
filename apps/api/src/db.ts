// Database access. Every request runs in one transaction as the runtime principal (a login in vioi_app),
// with app.user_id set locally, so Postgres RLS is the tenant boundary. Owner credentials are never used.
import type { PGlite, Transaction } from '@electric-sql/pglite';
import pg from 'pg';
const pgTypeParsers = pg.types;

export interface Q {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
}
export interface Database {
  /** Runs fn in a transaction as the runtime principal; userId (if given) becomes app.user_id. */
  tx<T>(userId: string | null, fn: (q: Q) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
async function setUser(q: Q, userId: string | null) {
  if (userId !== null && !UUID.test(userId)) throw new Error('invalid user id');
  await q.query(`select set_config('app.user_id', $1, true)`, [userId ?? '']);
}

/**
 * PGlite (tests and local dev). PGlite has a single superuser connection, so each transaction switches to
 * the runtime login with SET LOCAL SESSION AUTHORIZATION and runs the same guard production runs.
 * Operations are serialized (PGlite is single-connection).
 */
export function pgliteDatabase(db: PGlite, login = 'vioi_api'): Database {
  if (!/^[a-z_][a-z0-9_]*$/.test(login)) throw new Error('invalid login role');
  let chain: Promise<unknown> = Promise.resolve();
  return {
    tx<T>(userId: string | null, fn: (q: Q) => Promise<T>) {
      const run = () => db.transaction(async (t: Transaction) => {
        const q: Q = { query: async <R>(sql: string, params?: unknown[]) => (await t.query<R>(sql, params)).rows };
        await t.exec(`set local session authorization ${login}`);
        await q.query('select assert_runtime_session()');
        await setUser(q, userId);
        return fn(q);
      });
      const p = chain.then(run, run);
      chain = p.catch(() => undefined);
      return p as Promise<T>;
    },
    close: () => db.close(),
  };
}

/**
 * Make node-postgres return what PGlite returns, so tests on PGlite describe production:
 * date -> Date at UTC midnight (pg's default is local midnight, which shifts days off UTC),
 * int8 -> number (money_minor is capped at 2^53-1 by its domain; anything larger fails loudly).
 */
export const pgTypes = {
  getTypeParser(oid: number, format?: string): (v: string) => unknown {
    if (oid === 1082) return (v: string) => new Date(`${v}T00:00:00Z`);
    if (oid === 20) return (v: string) => { const n = Number(v); if (!Number.isSafeInteger(n)) throw new RangeError('int8 outside safe range'); return n; };
    return (pgTypeParsers.getTypeParser as (o: number, f?: string) => (v: string) => unknown)(oid, format as 'text');
  },
};

/** node-postgres pool connected as the runtime login. Each new physical connection is checked once. */
export function pgDatabase(pool: pg.Pool): Database {
  const checked = new WeakSet<object>();
  return {
    async tx<T>(userId: string | null, fn: (q: Q) => Promise<T>) {
      const client = await pool.connect();
      try {
        if (!checked.has(client)) { await client.query('select assert_runtime_session()'); checked.add(client); }
        await client.query('begin');
        const q: Q = { query: async <R>(sql: string, params?: unknown[]) => (await client.query({ text: sql, values: params as unknown[], types: pgTypes })).rows as R[] };
        await setUser(q, userId);
        const out = await fn(q);
        await client.query('commit');
        return out;
      } catch (e) {
        await client.query('rollback').catch(() => undefined);
        throw e;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

/** Creates the runtime login on a fresh PGlite database after migrations (tests/dev only). */
export async function createPgliteRuntimeLogin(db: PGlite, login = 'vioi_api') {
  await db.exec(`create role ${login} login in role vioi_app`);
}
