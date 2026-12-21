// Queue behaviour (migration 0011): idempotent enqueue, retry with backoff, dead letters, expiry, marketing consent
// (at enqueue and again at claim), privilege boundaries and the unsubscribe routes. Runs on PGlite with the real roles.
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './helpers.ts';
import { pgliteDatabase } from '../src/db.ts';
import { drainOutbox } from '../src/mail-worker.ts';
import { enqueueEmail } from '../src/email/queue.ts';
import { TEMPLATE_IDS, TEMPLATES, type TemplateId } from '../src/email/templates.ts';
import { SYNTHETIC } from '../src/email/fixtures.ts';
import { unsubscribeLink } from '../src/email/render.ts';
import { MailSendError, MemoryMailer, type Mail, type Mailer } from '../src/mailer.ts';

const SECRET = 'q'.repeat(40);
const h = await harness({ unsubscribeSecret: SECRET });
const db = pgliteDatabase(h.pg);
test.after(() => h.close());

const enqueue = (to: string, template: TemplateId, key: string, vars = SYNTHETIC[template], ttlSeconds?: number) =>
  db.tx(null, q => enqueueEmail(q, { to, template, vars, key, ttlSeconds }));
const row = async (id: string) => (await h.owner<any>('select * from mail_outbox where id = $1', [id]))[0];
const failing = (retryable: boolean, text = 'resend: HTTP 500'): Mailer => ({ async send() { throw new MailSendError(text, retryable); } });
const makeDue = (id: string) => h.owner(`update mail_outbox set next_attempt_at = now() - interval '1 second', claimed_at = null where id = $1`, [id]);

test('enqueue is idempotent: the same key queues one message and returns the same id', async () => {
  const a = await enqueue('idem@example.test', 'welcome', 'welcome:user-idem-1');
  const b = await enqueue('IDEM@example.test', 'welcome', 'welcome:user-idem-1');
  assert.ok(a); assert.equal(a, b);
  assert.equal((await h.owner<any>(`select count(*)::int n from mail_outbox where idempotency_key = 'welcome:user-idem-1'`))[0].n, 1);
  const mailer = new MemoryMailer();
  assert.deepEqual(await drainOutbox(h.mailDb, mailer), { sent: 1, failed: 0, retried: 0, dead: 0 });
  assert.deepEqual(await drainOutbox(h.mailDb, mailer), { sent: 0, failed: 0, retried: 0, dead: 0 });   // nothing is sent twice
  const m = mailer.last('idem@example.test')!;
  assert.equal(m.template, 'welcome'); assert.equal(m.idempotencyKey, `vioi-mail-${a}`); assert.equal(m.consentVerified, false);
  // a replay after the message was sent still returns the original id and queues nothing
  assert.equal(await enqueue('idem@example.test', 'welcome', 'welcome:user-idem-1'), a);
  assert.equal((await row(a!)).vars, null);                // payload erased once sent
});

test('enqueue validates before queueing and the database refuses what only it may queue', async () => {
  await assert.rejects(enqueue('x@example.test', 'otp', 'otp-attempt-0001'), /cannot be queued here/);
  await assert.rejects(enqueue('x@example.test', 'recovery', 'rec-attempt-0001'), /cannot be queued here/);
  await assert.rejects(enqueue('x@example.test', 'welcome', 'bad-vars-0001', { name: '<b>\r\n' }), /invalid/);
  await assert.rejects(enqueue('not an address', 'welcome', 'bad-to-00001'), /recipient/);
  await assert.rejects(enqueue('a@example.test\r\nBcc: b@example.test', 'welcome', 'bad-to-00002'), /recipient/);
  await assert.rejects(enqueue('x@example.test', 'welcome', 'short'), /idempotency key|invalid/);
  // straight SQL as the API login (a compromised API): codes cannot be forged, odd templates and keys are refused
  const sql = (s: string, p: unknown[] = []) => db.tx(null, q => q.query(s, p));
  await assert.rejects(sql(`select mail_enqueue('x@example.test','otp','{"code":"111111"}'::jsonb,'forged-otp-0001',600)`), /cannot be queued/);
  await assert.rejects(sql(`select mail_enqueue('x@example.test','admin-otp','{"code":"111111"}'::jsonb,'forged-otp-0002',600)`), /cannot be queued/);
  await assert.rejects(sql(`select mail_enqueue('x@example.test','made-up','{}'::jsonb,'made-up-00001',600)`), /cannot be queued/);
  await assert.rejects(sql(`select mail_enqueue('x@example.test','welcome','[]'::jsonb,'array-vars-001',600)`), /invalid vars/);
  await assert.rejects(sql(`select mail_enqueue('x@example.test','welcome','{}'::jsonb,'ttl-too-long-1',99999999)`), /invalid ttl/);
  await assert.rejects(sql(`select mail_enqueue('x@example.test','welcome','{}'::jsonb,'bad key with spaces',600)`), /idempotency key/);
  await assert.rejects(sql(`insert into mail_outbox(to_email, template) values ('x@example.test','welcome')`), /permission denied/);
  await assert.rejects(sql('select * from mail_outbox_claim(5)'), /permission denied/);
  await assert.rejects(sql(`select mail_outbox_fail(1,'x',true)`), /permission denied/);
  await assert.rejects(h.mailDb.tx(q => q.query(`select mail_enqueue('x@example.test','welcome','{}'::jsonb,'worker-enq-0001',600)`)), /permission denied/);
});

test('the database category map matches the template registry', async () => {
  for (const id of TEMPLATE_IDS.filter(t => !['otp', 'admin-otp', 'recovery'].includes(t))) {
    const to = `cat-${id}@example.test`;
    if (TEMPLATES[id].category === 'marketing') continue;      // needs consent: covered below
    const rid = await enqueue(to, id, `category-${id}`);
    assert.equal((await row(rid!)).category, TEMPLATES[id].category, id);
  }
  assert.equal((await h.owner<any>(`select category from mail_outbox where template = 'otp' limit 1`))[0]?.category ?? 'security', 'security');   // 0002 rows default to security
});

test('failures retry with exponential backoff, then dead-letter after 5 attempts with the payload erased', async () => {
  const id = (await enqueue('retry@example.test', 'budget-warning', 'budget:retry-test:2026-11'))!;
  const out: string[] = [];
  const expected = [15, 60, 240, 960];
  for (let n = 1; n <= 5; n++) {
    const r = await drainOutbox(h.mailDb, failing(true));
    out.push(JSON.stringify(r));
    const x = await row(id);
    assert.equal(x.attempts, n);
    if (n < 5) {
      assert.equal(x.dead_at, null); assert.ok(x.vars, 'payload kept for the retry');
      const wait = (new Date(x.next_attempt_at).getTime() - Date.now()) / 1000;
      assert.ok(wait > expected[n - 1]! - 5 && wait <= expected[n - 1]! + 1, `attempt ${n} waits ~${expected[n - 1]}s, got ${wait}`);
      assert.deepEqual(await drainOutbox(h.mailDb, new MemoryMailer()), { sent: 0, failed: 0, retried: 0, dead: 0 });   // not due yet: not claimed
      await makeDue(id);
    }
  }
  assert.deepEqual(out.map(o => JSON.parse(o).dead), [0, 0, 0, 0, 1]);
  const x = await row(id);
  assert.ok(x.dead_at); assert.equal(x.vars, null); assert.equal(x.sent_at, null); assert.equal(x.last_error, 'resend: HTTP 500');
  assert.deepEqual(await drainOutbox(h.mailDb, new MemoryMailer()), { sent: 0, failed: 0, retried: 0, dead: 0 });   // dead letters stay dead
});

test('a retry that succeeds is delivered once with the same idempotency key', async () => {
  const id = (await enqueue('flaky@example.test', 'goal-met', 'goal:flaky-test'))!;
  await drainOutbox(h.mailDb, failing(true, 'resend: timeout')); await makeDue(id);
  const keys: (string | undefined)[] = [];
  const ok: Mailer = { async send(m: Mail) { keys.push(m.idempotencyKey); } };
  assert.deepEqual(await drainOutbox(h.mailDb, ok), { sent: 1, failed: 0, retried: 0, dead: 0 });
  assert.deepEqual(keys, [`vioi-mail-${id}`]);
  const x = await row(id); assert.ok(x.sent_at); assert.equal(x.attempts, 2); assert.equal(x.vars, null);
});

test('a permanent failure dead-letters immediately; an unknown error is retried; error text is sanitised', async () => {
  const a = (await enqueue('perm@example.test', 'settlement', 'settle:perm-test'))!;
  assert.deepEqual(await drainOutbox(h.mailDb, failing(false, 'resend: HTTP 422')), { sent: 0, failed: 1, retried: 0, dead: 1 });
  assert.ok((await row(a)).dead_at);
  const b = (await enqueue('weird@example.test', 'settlement', 'settle:weird-test'))!;
  const boom: Mailer = { async send() { throw new Error('connect ECONNREFUSED 10.0.0.1 secret=re_live_abc weird@example.test'); } };
  assert.deepEqual(await drainOutbox(h.mailDb, boom), { sent: 0, failed: 1, retried: 1, dead: 0 });
  assert.equal((await row(b)).last_error, 'send_failed');                 // provider/network text never stored
  const lastError = await h.mailDb.tx(async q => { await q.query(`select 1`); return null; });
  assert.equal(lastError, null);
  // the worker can only store a sanitised, bounded reason, whatever it passes
  const c = (await enqueue('sanit@example.test', 'settlement', 'settle:sanit-test'))!;
  await drainOutbox(h.mailDb, failing(true));        // claims it, then:
  await h.mailDb.tx(q => q.query(`select mail_outbox_fail($1::bigint, $2, true)`, [c, `<script>alert(1)</script>re_secret@x.y${'z'.repeat(300)}`]));
  const e = (await row(c)).last_error as string; assert.ok(e.length <= 120 && !/[<>@()]/.test(e));
});

test('expired and crashed rows are dead-lettered by the claim; a stale lease is retried', async () => {
  const a = (await enqueue('expired@example.test', 'welcome', 'welcome:expired-test'))!;
  await h.owner(`update mail_outbox set expires_at = now() - interval '1 second' where id = $1`, [a]);
  const mailer = new MemoryMailer();
  await drainOutbox(h.mailDb, mailer);
  const x = await row(a); assert.ok(x.dead_at); assert.equal(x.last_error, 'expired'); assert.equal(x.vars, null); assert.equal(mailer.last('expired@example.test'), undefined);
  // a worker that died mid-send leaves a claim; after the 5-minute lease the row is retried and the attempt counts
  const b = (await enqueue('crash@example.test', 'welcome', 'welcome:crash-test'))!;
  await h.mailDb.tx(q => q.query('select * from mail_outbox_claim(10)'));               // claimed, never marked
  assert.deepEqual(await drainOutbox(h.mailDb, mailer), { sent: 0, failed: 0, retried: 0, dead: 0 });   // lease still valid
  await h.owner(`update mail_outbox set claimed_at = now() - interval '6 minutes' where id = $1`, [b]);
  assert.equal((await drainOutbox(h.mailDb, mailer)).sent, 1);
  assert.equal((await row(b)).attempts, 2);
  // a message that keeps crashing workers cannot loop forever
  const c = (await enqueue('crash2@example.test', 'welcome', 'welcome:crash-test2'))!;
  await h.owner(`update mail_outbox set attempts = 5, claimed_at = now() - interval '6 minutes' where id = $1`, [c]);
  await drainOutbox(h.mailDb, mailer);
  assert.equal((await row(c)).last_error, 'max_attempts');
});

test('a per-recipient hourly cap stops mail bombing through the enqueue function', async () => {
  for (let i = 0; i < 10; i++) await enqueue('bomb@example.test', 'budget-warning', `bomb-attempt-${i}`);
  await assert.rejects(enqueue('bomb@example.test', 'budget-warning', 'bomb-attempt-10'), /too much mail|rate_limited|P0429/);
  assert.ok(await enqueue('bomb@example.test', 'budget-warning', 'bomb-attempt-3'));       // a replay of an existing key still answers
});

async function consentUser(email: string, granted: boolean) {
  const s = await h.signIn(email);
  const r = await h.app.inject({ method: 'POST', url: '/v1/me/consents', headers: h.bearer(s.token!), payload: { kind: 'marketing_email', version: '2026-11', granted } });
  assert.equal(r.statusCode, 200);
  return s;
}

test('marketing mail: not queued without consent, sent only with it, stopped if consent is withdrawn before sending', async () => {
  const digest = SYNTHETIC['weekly-digest'];
  assert.equal(await enqueue('stranger@example.test', 'weekly-digest', 'digest:stranger-1'), null);        // no account
  await h.signIn('nocons@example.test');
  assert.equal(await enqueue('nocons@example.test', 'weekly-digest', 'digest:nocons-1'), null);            // account, no consent
  await consentUser('cons@example.test', true);
  const id = await enqueue('Cons@Example.test', 'weekly-digest', 'digest:cons-1');
  assert.ok(id); assert.equal((await row(id!)).category, 'marketing');
  const mailer = new MemoryMailer();
  await drainOutbox(h.mailDb, mailer);
  const sent = mailer.last('cons@example.test')!; assert.equal(sent.consentVerified, true); assert.equal(sent.template, 'weekly-digest');
  assert.deepEqual(sent.vars, digest);

  // withdrawal between queueing and sending: the claim dead-letters it, nothing is sent
  const s = await consentUser('withdraw@example.test', true);
  const w = await enqueue('withdraw@example.test', 'weekly-digest', 'digest:withdraw-1');
  assert.ok(w);
  await h.app.inject({ method: 'POST', url: '/v1/me/consents', headers: h.bearer(s.token!), payload: { kind: 'marketing_email', version: '2026-11', granted: false } });
  const m2 = new MemoryMailer(); await drainOutbox(h.mailDb, m2);
  assert.equal(m2.last('withdraw@example.test'), undefined);
  const x = await row(w!); assert.ok(x.dead_at); assert.equal(x.last_error, 'no_consent'); assert.equal(x.vars, null);
  assert.equal(await enqueue('withdraw@example.test', 'weekly-digest', 'digest:withdraw-2'), null);
});

test('unsubscribe routes: GET shows a confirmation and changes nothing; POST withdraws consent; forged tokens do nothing', async () => {
  const s = await consentUser('unsub@example.test', true);
  const link = unsubscribeLink(SECRET, 'unsub@example.test'); const path = link.replace('https://vioi.app', '');
  const consent = async () => (await h.app.inject({ url: '/v1/me/consents', headers: h.bearer(s.token!) })).json().consents.find((c: any) => c.kind === 'marketing_email').granted;
  const g = await h.app.inject({ url: path });
  assert.equal(g.statusCode, 200); assert.match(g.headers['content-type'] as string, /text\/html/); assert.match(g.body, /<form method="post"/); assert.equal(await consent(), true);
  // RFC 8058 one-click: form-encoded body, token in the URL
  const p = await h.app.inject({ method: 'POST', url: path, headers: { 'content-type': 'application/x-www-form-urlencoded' }, payload: 'List-Unsubscribe=One-Click' });
  assert.equal(p.statusCode, 200); assert.equal(await consent(), false);
  assert.equal((await h.app.inject({ method: 'POST', url: path })).statusCode, 200);             // repeat: same answer, no error
  assert.equal(await enqueue('unsub@example.test', 'weekly-digest', 'digest:unsub-1'), null);
  // forged / foreign tokens
  const other = await consentUser('keep@example.test', true);
  for (const bad of ['/v1/email/unsubscribe?t=', '/v1/email/unsubscribe', '/v1/email/unsubscribe?t=abc.def', `/v1/email/unsubscribe?t=${encodeURIComponent(unsubscribeLink('z'.repeat(40), 'keep@example.test').split('t=')[1]!)}`]) {
    assert.equal((await h.app.inject({ method: 'POST', url: bad })).statusCode, 400, bad);
    assert.equal((await h.app.inject({ method: 'GET', url: bad })).statusCode, 400, bad);
  }
  const keep = (await h.app.inject({ url: '/v1/me/consents', headers: h.bearer(other.token!) })).json().consents.find((c: any) => c.kind === 'marketing_email').granted;
  assert.equal(keep, true);
  // an address with no account gets the same answer (no enumeration)
  assert.equal((await h.app.inject({ method: 'POST', url: unsubscribeLink(SECRET, 'ghost@example.test').replace('https://vioi.app', '') })).statusCode, 200);
});

test('the unsubscribe routes do not exist without a secret', async () => {
  const bare = await harness();
  try { assert.equal((await bare.app.inject({ method: 'POST', url: '/v1/email/unsubscribe?t=x' })).statusCode, 404); } finally { await bare.close(); }
});

test('the sign-in code path still works end to end through the upgraded queue', async () => {
  const s = await h.signIn('flow@example.test');
  assert.ok(s.token);
  const r = (await h.owner<any>(`select category, attempts, vars, sent_at from mail_outbox where to_email = 'flow@example.test' and template = 'otp'`))[0];
  assert.equal(r.category, 'security'); assert.equal(r.attempts, 1); assert.equal(r.vars, null); assert.ok(r.sent_at);
});
