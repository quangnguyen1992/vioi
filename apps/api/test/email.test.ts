// Email layer: templates, variable validation, safe subjects, escaping, categories, sender map, unsubscribe tokens, Resend transport.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { SYNTHETIC, PREVIEW_RECIPIENT, PREVIEW_UNSUBSCRIBE_SECRET } from '../src/email/fixtures.ts';
import { renderEmail, unsubscribeLink, unsubscribeToken, verifyUnsubscribeToken, EmailPolicyError } from '../src/email/render.ts';
import { TEMPLATE_IDS, TEMPLATES, type TemplateId } from '../src/email/templates.ts';
import { assertSenderMap, senderFor, SENDER_MAP, SENDER_KEYS, type SenderMap } from '../src/email/senders.ts';
import { EmailValidationError, validateVars } from '../src/email/vars.ts';
import { render, ResendMailer, MailSendError } from '../src/mailer.ts';

const unsub = unsubscribeLink(PREVIEW_UNSUBSCRIBE_SECRET, PREVIEW_RECIPIENT);
const go = (id: TemplateId, vars: Record<string, string> = SYNTHETIC[id]) => renderEmail(id, vars, { marketingConsent: true, unsubscribeUrl: unsub });

test('all 19 templates render HTML and plain text in Vietnamese with the brand', () => {
  assert.equal(TEMPLATE_IDS.length, 19);
  for (const id of TEMPLATE_IDS) {
    const r = go(id);
    assert.match(r.html, /<html lang="vi"/, id);
    assert.ok(r.html.includes('#193C32') && r.html.includes('#C8EA7C'), `${id}: forest and the lime-300 wordmark dot`);
    assert.match(r.html, /Be Vietnam Pro/); assert.match(r.html, /Newsreader,/);         // editorial serif headings assert.match(r.html, /Arial,sans-serif/);
    assert.match(r.html, /<table role="presentation"/);                              // table-based layout
    assert.match(r.html, /name="color-scheme" content="light dark"/); assert.match(r.html, /prefers-color-scheme:dark/);
    assert.match(r.html, /data-ogsc/);                                                // Outlook.com dark mode
    assert.match(r.html, /<!--\[if mso\]>/);                                          // Outlook conditional
    assert.ok(!/<img|<script|<iframe|<form|javascript:|<link /i.test(r.html), `${id}: no images, scripts, forms or remote resources`);
    assert.ok(!/<[a-z!][^>]*>/i.test(r.text), `${id}: plain text has no markup`);
    assert.ok(r.text.length > 40 && r.text.includes('vioi.app'));
    assert.ok(r.text.includes(r.html.match(/<h1[^>]*>([^<]*)<\/h1>/)![1]!.replace(/&amp;/g, '&')), `${id}: same heading in both parts`);
  }
});

test('subjects and preheaders are constants: no variable, amount, code or name can reach them', () => {
  const sentinels = ['987654321', '482916', 'Minh Anh', 'Quang Huy', 'Chuyến Đà Lạt', 'Quỹ du lịch', 'VH-20481', 'UV-7K2Q9D', 'Software Developer'];
  for (const id of TEMPLATE_IDS) {
    const r = go(id);
    assert.equal(r.subject, TEMPLATES[id].subject); assert.equal(r.preheader, TEMPLATES[id].preheader);
    assert.ok(!/\d/.test(r.subject + r.preheader), `${id}: no digits in subject or preheader`);
    assert.ok(!/[\r\n<>]/.test(r.subject) && r.subject.length <= 70);
    for (const s of sentinels) assert.ok(!r.subject.includes(s) && !r.preheader.includes(s), `${id} leaks ${s}`);
    assert.ok(!/(₫|đồng|VND|\$|%)/i.test(r.subject + r.preheader));
    // the hidden preheader text in the HTML is the constant, not variable content
    assert.ok(r.html.includes(`>${r.preheader.replace(/&/g, '&amp;')}`));
  }
  // changing every variable never changes subject or preheader
  const a = go('budget-warning'), b = go('budget-warning', { ...SYNTHETIC['budget-warning'], category: 'Khác', spent: '1', limit: '2', percent: '1' });
  assert.equal(a.subject, b.subject); assert.equal(a.preheader, b.preheader);
});

test('amounts appear in the body only when the user opted in (showAmounts=1)', () => {
  for (const id of ['budget-warning', 'recurring-bill', 'goal-met', 'repayment-reminder', 'settlement', 'weekly-digest'] as const) {
    const on = go(id), { showAmounts: _drop, ...rest } = SYNTHETIC[id], off = go(id, rest), off0 = go(id, { ...rest, showAmounts: '0' });
    assert.match(on.text, /₫/, `${id} shows amounts when opted in`);
    for (const r of [off, off0]) assert.ok(!/₫|\d{1,3}(\.\d{3})+/.test(r.text + r.html.replace(/#[0-9A-Fa-f]{6}/g, '')), `${id} hides amounts by default`);
  }
  assert.match(go('budget-warning').text, /4\.250\.000 ₫/);
});

test('every variable is HTML-escaped (no markup injection) and the text part stays plain', () => {
  const evil = `<script>a</script>"y'&`;
  for (const id of TEMPLATE_IDS) {
    const vars = { ...SYNTHETIC[id] };
    let injected = 0;
    for (const [k, f] of Object.entries(TEMPLATES[id].spec)) if ((f.kind === 'text' || f.kind === 'multiline') && k in vars) { vars[k] = evil; injected++; }
    const r = go(id, vars);
    assert.ok(!r.html.includes('<script>a<'), `${id}: raw script tag`);
    if (injected) { assert.ok(r.html.includes('&lt;script&gt;a&lt;/script&gt;'), id); assert.ok(r.html.includes('&quot;y&#39;&amp;')); }
    assert.ok(!/ on\w+=/i.test(r.html));
  }
});

test('variable validation: unknown, missing, malformed and hostile values are refused; errors never echo values', () => {
  const bad = (id: TemplateId, vars: unknown, what: RegExp | string) =>
    assert.throws(() => renderEmail(id, vars, { marketingConsent: true, unsubscribeUrl: unsub }), (e: Error) => {
      assert.ok(e instanceof EmailValidationError, `${id} ${JSON.stringify(Object.keys(vars ?? {}))}`);
      assert.match(e.message, what instanceof RegExp ? what : new RegExp(what));
      for (const v of Object.values(vars ?? {})) if (typeof v === 'string' && v.length > 5) assert.ok(!e.message.includes(v));
      return true;
    });
  const nl = SYNTHETIC['new-login'];
  bad('otp', { code: '12345' }, 'code'); bad('otp', { code: '1234567' }, 'code'); bad('otp', { code: '<b>1</b>' }, 'code'); bad('otp', {}, /code \(missing\)/);
  bad('otp', { code: '123456', extra: 'x' }, /extra \(unknown\)/); bad('otp', { code: 123456 }, 'code'); bad('otp', { code: '123456', minutes: '0' }, 'minutes');
  bad('new-login', { ...nl, device: 'iPhone\r\nBcc: attacker@example.test' }, 'device');            // header / line injection
  bad('new-login', { ...nl, device: 'abc‮evil' }, 'device');                                    // bidi override
  bad('new-login', { ...nl, device: 'a'.repeat(81) }, 'device'); bad('new-login', { ...nl, device: ' padded ' }, 'device');
  bad('new-login', { ...nl, when: '2026-13-40T00:00:00Z' }, 'when'); bad('new-login', { ...nl, when: 'yesterday' }, 'when');
  bad('revoked-session', { ...SYNTHETIC['revoked-session'], by: 'someone' }, 'by');
  for (const u of ['http://vioi.app/app/moi', 'https://evil.example/app/moi', 'https://vioi.app.evil.example/app', 'https://user:pw@vioi.app/app',
    'javascript:alert(1)', 'https://vioi.app/other', 'https://vioi.app:8443/app', 'https://vioi.app/app\r\nX: y', '//vioi.app/app'])
    bad('group-invite', { ...SYNTHETIC['group-invite'], inviteUrl: u }, 'inviteUrl');
  for (const m of ['-5', '1.5', '1e9', '0123', '12345678901234', 'abc']) bad('budget-warning', { ...SYNTHETIC['budget-warning'], spent: m }, 'spent');
  bad('budget-warning', { ...SYNTHETIC['budget-warning'], percent: '1001' }, 'percent'); bad('budget-warning', { ...SYNTHETIC['budget-warning'], showAmounts: 'yes' }, 'showAmounts');
  bad('recurring-bill', { ...SYNTHETIC['recurring-bill'], due: '2026-02-30' }, 'due');
  bad('ticket-received', { ...SYNTHETIC['ticket-received'], ref: 'vh-1' }, 'ref');
  bad('support-reply', { ...SYNTHETIC['support-reply'], message: 'x'.repeat(2001) }, 'message');
  bad('welcome', 'nope', /\(vars\)/); bad('welcome', null, /\(vars\)/);
  assert.throws(() => renderEmail('not-a-template', {}), EmailPolicyError);
  assert.equal(validateVars({ a: { kind: 'text', max: 5 } }, { a: 'ok' }).a, 'ok');
  // multi-line support text is allowed (CRLF normalised) but not control characters
  assert.equal(validateVars({ m: { kind: 'multiline', max: 50 } }, { m: 'a\r\nb' }).m, 'a\nb');
  assert.throws(() => validateVars({ m: { kind: 'multiline', max: 50 } }, { m: 'a\u0007b' }));
});

test('categories: security templates are locked; marketing needs consent and an unsubscribe link; others carry neither', () => {
  const cat = Object.fromEntries(TEMPLATE_IDS.map(i => [i, TEMPLATES[i].category]));
  for (const i of ['otp', 'admin-otp', 'new-login', 'revoked-session', 'recovery'] as const) assert.equal(cat[i], 'security', i);
  assert.equal(cat['weekly-digest'], 'marketing');
  for (const i of ['welcome', 'group-invite', 'budget-warning', 'recurring-bill', 'goal-met', 'repayment-reminder', 'settlement', 'ticket-received', 'support-reply', 'apply-received', 'apply-new', 'apply-followup', 'apply-update'] as const) assert.equal(cat[i], 'transactional', i);

  const d = SYNTHETIC['weekly-digest'];
  assert.throws(() => renderEmail('weekly-digest', d, { unsubscribeUrl: unsub }), /consent/);                                    // no consent
  assert.throws(() => renderEmail('weekly-digest', d, { marketingConsent: false, unsubscribeUrl: unsub }), /consent/);
  assert.throws(() => renderEmail('weekly-digest', d, { marketingConsent: true }), /unsubscribe/);                               // no link
  assert.throws(() => renderEmail('weekly-digest', d, { marketingConsent: true, unsubscribeUrl: 'https://evil.example/u?t=1' }), /unsubscribe/);
  assert.throws(() => renderEmail('weekly-digest', d, { marketingConsent: true, unsubscribeUrl: `${unsub}">` }), /unsubscribe/);
  const m = go('weekly-digest');
  assert.equal(m.headers['List-Unsubscribe'], `<${unsub}>`); assert.equal(m.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  assert.ok(m.html.includes(`href="${unsub}"`) && m.text.includes(unsub) && m.text.includes('Hủy đăng ký'));
  for (const id of TEMPLATE_IDS.filter(i => cat[i] !== 'marketing')) {
    const r = go(id);          // an unsubscribe link offered to a non-marketing template is ignored, never rendered
    assert.deepEqual(r.headers, {}); assert.ok(!r.html.includes('/v1/email/unsubscribe') && !/Hủy đăng ký/.test(r.text), id);
  }
});

test('the legacy render() keeps the sign-in contract: six-digit code only, minutes, code not in the subject', () => {
  const r = render({ to: 'a@b.vn', template: 'otp', vars: { code: '012345' } }, 7);
  assert.match(r.text, /012345/); assert.match(r.html, /012345/); assert.match(r.text, /7 phút/); assert.ok(!r.subject.includes('012345'));
  assert.equal(render({ to: 'a@b.vn', template: 'admin-otp', vars: { code: '999999' } }).subject, 'Mã đăng nhập trang quản trị Vioi');
  for (const code of ['', '12345', '<b>1</b>', '1234567', '12345a']) assert.throws(() => render({ to: 'a@b.vn', template: 'otp', vars: { code } }));
});

test('sender map: one config, every template mapped exactly once, vioi.app only, safe display names', () => {
  assertSenderMap();
  assert.deepEqual([...SENDER_KEYS], ['hello', 'accounts', 'security', 'digest', 'support', 'billing']);
  for (const k of SENDER_KEYS) assert.equal(SENDER_MAP[k].address, `${k}@vioi.app`);
  const mapped = SENDER_KEYS.flatMap(k => SENDER_MAP[k].templates);
  assert.deepEqual([...mapped].sort(), [...TEMPLATE_IDS].sort());
  assert.equal(new Set(mapped).size, mapped.length);
  assert.equal(senderFor('otp').from, 'Vioi Bảo mật <security@vioi.app>'); assert.equal(senderFor('otp').replyTo, 'security@vioi.app');
  assert.equal(senderFor('weekly-digest').key, 'digest'); assert.equal(senderFor('support-reply').key, 'support'); assert.equal(senderFor('welcome').replyTo, 'hello@vioi.app');
  assert.deepEqual(SENDER_MAP.billing.templates, []);
  for (const bad of [{ name: 'Vioi\r\nBcc: x@y.z' }, { name: 'A <b@c.d>' }, { name: 'a"b' }, { address: 'x@evil.example' }, { replyTo: 'a@b.c' }, { address: 'a b@vioi.app' }] as const)
    assert.throws(() => assertSenderMap({ ...SENDER_MAP, hello: { ...SENDER_MAP.hello, ...bad } } as SenderMap), /invalid entry/);
  assert.throws(() => assertSenderMap({ ...SENDER_MAP, billing: { ...SENDER_MAP.billing, templates: ['welcome'] } }), /mapped twice/);
  const r = go('ticket-received'); assert.equal(r.from, 'Vioi Hỗ trợ <support@vioi.app>');
  assert.ok(!/[\r\n]/.test(r.from + r.replyTo));
});

test('unsubscribe tokens: round trip, tamper-proof, secret-bound, case-normalised', () => {
  const s = PREVIEW_UNSUBSCRIBE_SECRET, t = unsubscribeToken(s, 'Minh.Anh@Example.test');
  assert.equal(verifyUnsubscribeToken(s, t), 'minh.anh@example.test');
  assert.equal(verifyUnsubscribeToken(s + 'x', t), null);
  const [a, b] = t.split('.') as [string, string];
  const other = Buffer.from('victim@example.test').toString('base64url');
  assert.equal(verifyUnsubscribeToken(s, `${other}.${b}`), null);              // swap the address, keep the MAC
  assert.equal(verifyUnsubscribeToken(s, `${a}.${b.slice(0, -1)}A`), null);
  for (const junk of ['', 'x', '.', `${a}.`, `${a}.${b}.extra`, `${a}`, '../..', 'a'.repeat(500) + '.' + b]) assert.equal(verifyUnsubscribeToken(s, junk), null);
  assert.ok(unsubscribeLink(s, 'a@example.test').startsWith('https://vioi.app/v1/email/unsubscribe?t='));
});

const okFetch = (calls: { url: string; init: RequestInit }[], status = 200) =>
  (async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response('{"id":"x"}', { status }); }) as unknown as typeof fetch;

test('Resend transport: sender map From/Reply-To, List-Unsubscribe, idempotency key; legacy override', async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const m = new ResendMailer({ apiKey: 're_test_key_123', from: 'Vioi <no-reply@vioi.app>', replyTo: 'hello@vioi.app', fetch: okFetch(calls), senders: SENDER_MAP, unsubscribeSecret: PREVIEW_UNSUBSCRIBE_SECRET });
  await m.send({ to: 'an@vidu.vn', template: 'otp', vars: { code: '123456' }, idempotencyKey: 'vioi-mail-7' });
  await m.send({ to: 'an@vidu.vn', template: 'weekly-digest', vars: SYNTHETIC['weekly-digest'], consentVerified: true });
  const [otp, dig] = calls.map(c => JSON.parse(String(c.init.body)));
  assert.equal(otp.from, 'Vioi Bảo mật <security@vioi.app>'); assert.equal(otp.reply_to, 'security@vioi.app'); assert.equal(otp.headers, undefined);
  assert.equal((calls[0]!.init.headers as Record<string, string>)['idempotency-key'], 'vioi-mail-7');
  assert.equal((calls[1]!.init.headers as Record<string, string>)['idempotency-key'], undefined);
  assert.equal(dig.from, 'Vioi Tổng kết <digest@vioi.app>');
  assert.match(dig.headers['List-Unsubscribe'], /^<https:\/\/vioi\.app\/v1\/email\/unsubscribe\?t=[\w-]+\.[\w-]{43}>$/);
  assert.equal(dig.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  assert.equal(verifyUnsubscribeToken(PREVIEW_UNSUBSCRIBE_SECRET, dig.headers['List-Unsubscribe'].match(/t=([^>]+)>/)[1]), 'an@vidu.vn');
  // legacy kill switch: the configured From/Reply-To for everything
  const legacyCalls: { url: string; init: RequestInit }[] = [];
  await new ResendMailer({ apiKey: 're_test_key_123', from: 'Vioi <no-reply@vioi.app>', replyTo: 'hello@vioi.app', fetch: okFetch(legacyCalls) })
    .send({ to: 'an@vidu.vn', template: 'otp', vars: { code: '123456' } });
  const l = JSON.parse(String(legacyCalls[0]!.init.body)); assert.equal(l.from, 'Vioi <no-reply@vioi.app>'); assert.equal(l.reply_to, 'hello@vioi.app');
});

test('Resend transport: classifies failures and refuses unsafe mail before any request', async () => {
  const base = { apiKey: 're_test_key_123', from: 'no-reply@vioi.app', replyTo: null, senders: SENDER_MAP, unsubscribeSecret: PREVIEW_UNSUBSCRIBE_SECRET } as const;
  const send = (o: Partial<ConstructorParameters<typeof ResendMailer>[0]>, mail = { to: 'an@vidu.vn', template: 'otp' as TemplateId, vars: { code: '123456' } as Record<string, string> }) => new ResendMailer({ ...base, ...o }).send(mail);
  const kind = async (p: Promise<void>) => p.then(() => 'ok', (e: Error) => `${e instanceof MailSendError ? (e.retryable ? 'retry' : 'permanent') : 'other'}:${e.message}`);
  const st = (status: number) => (async () => new Response('{"message":"re_test_key_123 an@vidu.vn"}', { status })) as unknown as typeof fetch;
  assert.equal(await kind(send({ fetch: st(500) })), 'retry:resend: HTTP 500');
  assert.equal(await kind(send({ fetch: st(429) })), 'retry:resend: HTTP 429');
  assert.equal(await kind(send({ fetch: st(408) })), 'retry:resend: HTTP 408');
  assert.equal(await kind(send({ fetch: st(400) })), 'permanent:resend: HTTP 400');
  assert.equal(await kind(send({ fetch: st(401) })), 'permanent:resend: HTTP 401');
  assert.equal(await kind(send({ fetch: (async () => { throw new TypeError('fetch failed https://api.resend.com an@vidu.vn'); }) as unknown as typeof fetch })), 'retry:resend: network');
  // refused before any request: bad variables, marketing without verified consent, marketing without a secret
  let called = 0; const spy = (async () => { called++; return new Response('{}'); }) as unknown as typeof fetch;
  assert.equal(await kind(send({ fetch: spy }, { to: 'an@vidu.vn', template: 'otp', vars: { code: 'abc' } })), 'permanent:render: EmailValidationError');
  assert.equal(await kind(send({ fetch: spy }, { to: 'an@vidu.vn', template: 'weekly-digest', vars: SYNTHETIC['weekly-digest'] })), 'permanent:render: EmailPolicyError');
  assert.equal(await kind(send({ fetch: spy, unsubscribeSecret: null }, { to: 'an@vidu.vn', template: 'weekly-digest', vars: SYNTHETIC['weekly-digest'] })), 'permanent:render: EmailPolicyError');
  assert.equal(called, 0);
});

test('the preview script writes every template to a gitignored folder and refuses production', async () => {
  const { execFile } = await import('node:child_process'); const { promisify } = await import('node:util');
  const run = promisify(execFile);
  const script = new URL('../scripts/email-preview.ts', import.meta.url).pathname;
  const { stdout } = await run(process.execPath, [script], { env: { ...process.env, NODE_ENV: 'development' } });
  assert.match(stdout, /wrote 19 templates/);
  const dir = stdout.trim().replace(/^wrote 19 templates to /, '');
  assert.ok(dir.endsWith('.email-preview'));
  const index = await readFile(`${dir}/index.html`, 'utf8');
  for (const id of TEMPLATE_IDS) { assert.ok(index.includes(`${id}.html`)); assert.match(await readFile(`${dir}/${id}.html`, 'utf8'), /<html lang="vi"/); }
  const gi = await readFile(new URL('../../../.gitignore', import.meta.url), 'utf8');
  assert.match(gi, /^\.email-preview\/$/m);
  await assert.rejects(run(process.execPath, [script], { env: { ...process.env, NODE_ENV: 'production' } }), /refusing to run in production/);
  void mkdtemp;
});
