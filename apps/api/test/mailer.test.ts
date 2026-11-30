import test from 'node:test';
import assert from 'node:assert/strict';
import { render, ResendMailer } from '../src/mailer.ts';

test('templates render the code, escape nothing unexpected and refuse non-codes', () => {
  const r = render({ to: 'a@b.vn', template: 'otp', vars: { code: '012345' } });
  assert.match(r.text, /012345/); assert.match(r.html, /012345/); assert.equal(r.subject, 'Mã đăng nhập Vioi của bạn');
  assert.ok(!r.subject.includes('012345'));   // the code never appears in the subject (lock-screen previews)
  assert.match(render({ to: 'a@b.vn', template: 'admin-otp', vars: { code: '999999' } }).subject, /quản trị/);
  for (const code of ['', '12345', '<b>1</b>', '1234567']) assert.throws(() => render({ to: 'a@b.vn', template: 'otp', vars: { code } }));
});

test('Resend mailer posts one message and reports failures by status only', async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const ok = (async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response('{"id":"x"}', { status: 200 }); }) as unknown as typeof fetch;
  const m = new ResendMailer({ apiKey: 're_test_key_123', from: 'Vioi <no-reply@vioi.app>', replyTo: 'hello@vioi.app', fetch: ok });
  await m.send({ to: 'an@vidu.vn', template: 'otp', vars: { code: '123456' } });
  assert.equal(calls.length, 1); assert.equal(calls[0]!.url, 'https://api.resend.com/emails');
  const body = JSON.parse(String(calls[0]!.init.body));
  assert.deepEqual(body.to, ['an@vidu.vn']); assert.equal(body.from, 'Vioi <no-reply@vioi.app>'); assert.equal(body.reply_to, 'hello@vioi.app');
  assert.equal((calls[0]!.init.headers as Record<string, string>).authorization, 'Bearer re_test_key_123');

  const bad = (async () => new Response('{"message":"invalid key re_test_key_123"}', { status: 401 })) as unknown as typeof fetch;
  await assert.rejects(new ResendMailer({ apiKey: 're_test_key_123', from: 'no-reply@vioi.app', replyTo: null, fetch: bad }).send({ to: 'an@vidu.vn', template: 'otp', vars: { code: '123456' } }),
    (e: Error) => e.message === 'resend: HTTP 401');
});
