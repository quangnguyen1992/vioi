// Real-Postgres parity. The suite runs on PGlite; node-postgres decodes some types differently (date at local
// midnight, int8 as string), which shifted dates by a day and turned amounts into strings in the first PG16
// smoke test. This file runs only when VIOI_TEST_PG_URL (runtime login) and VIOI_TEST_PG_MAILER_URL are set,
// against a migrated database, and checks the decoded values and one full HTTP flow end to end.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';
import { buildApp } from '../src/app.ts';
import { pgDatabase, pgTypes } from '../src/db.ts';
import { MemoryMailer } from '../src/mailer.ts';
import { drainOutbox, pgMailerDatabase } from '../src/mail-worker.ts';

const url = process.env.VIOI_TEST_PG_URL, mailUrl = process.env.VIOI_TEST_PG_MAILER_URL;
const skip = !url || !mailUrl ? 'set VIOI_TEST_PG_URL and VIOI_TEST_PG_MAILER_URL to run against Postgres' : false;

test('pg decodes date, int8, numeric and timestamptz exactly like PGlite', { skip }, async () => {
  const sql = `select '2026-11-30'::date d, 65000::bigint b, 1.5::numeric n, '2026-11-30T01:02:03Z'::timestamptz t, null::date z`;
  const lite = new PGlite();
  const expected = (await lite.query(sql)).rows[0];
  await lite.close();
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    const got = (await c.query({ text: sql, types: pgTypes })).rows[0];
    assert.deepEqual(got, expected);
    await assert.rejects(c.query({ text: `select 9007199254740993::bigint v`, types: pgTypes }), /safe range/);
  } finally { await c.end(); }
});

test('HTTP flow on Postgres: sign in, accounts, expense, entries date, summary numbers', { skip }, async () => {
  const pool = new pg.Pool({ connectionString: url, max: 4 }), mailPool = new pg.Pool({ connectionString: mailUrl, max: 1 });
  const app = buildApp({ db: pgDatabase(pool), config: { sessionTtlSeconds: 3600, adminSessionTtlSeconds: 3600, otpTtlSeconds: 600, cookieSecure: true, authRatePerMinute: 1000 } });
  const mailer = new MemoryMailer();
  try {
    const email = `parity-${Date.now()}@example.test`;
    const s = await app.inject({ method: 'POST', url: '/v1/auth/email/start', payload: { email } });
    assert.equal(s.statusCode, 200, s.body);
    await drainOutbox(pgMailerDatabase(mailPool), mailer);
    const code = mailer.last(email)!.vars.code!;
    const v = await app.inject({ method: 'POST', url: '/v1/auth/email/verify', payload: { challengeId: s.json().challengeId, email, code, client: 'app' } });
    assert.equal(v.statusCode, 200, v.body);
    const headers = { authorization: `Bearer ${v.json().token}` };
    const hid = (await app.inject({ url: '/v1/me', headers })).json().households[0].id;
    const H = `/v1/households/${hid}`;
    const acct = async (name: string, type: string) => (await app.inject({ method: 'POST', url: `${H}/accounts`, headers, payload: { name, type } })).json().id as string;
    const wallet = await acct('Ví', 'asset'), food = await acct('Ăn uống', 'expense');
    const t = await app.inject({ method: 'POST', url: `${H}/transactions`, headers, payload: { kind: 'expense', amount: 65_000, accountId: wallet, otherAccountId: food, occurredOn: '2026-11-30', idempotencyKey: `parity-${Date.now()}` } });
    assert.equal(t.statusCode, 201, t.body);
    const entries = (await app.inject({ url: `${H}/entries`, headers })).json().entries;
    assert.equal(entries[0].occurred_on.slice(0, 10), '2026-11-30');
    for (const l of entries[0].lines) { assert.equal(typeof l.debit, 'number'); assert.equal(typeof l.credit, 'number'); }
    const sum = (await app.inject({ url: `${H}/summary?month=2026-11`, headers })).json();
    assert.equal(sum.expense, 65_000);
    assert.equal(sum.netWorth.accounts.find((a: any) => a.accountId === wallet).balance, -65_000);
  } finally { await app.close(); await pool.end(); await mailPool.end(); }
});
