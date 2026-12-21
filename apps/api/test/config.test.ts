import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig, ConfigError } from '../src/config.ts';

const ok = { DATABASE_URL: 'postgres://vioi_api@localhost/vioi', MAILER_DATABASE_URL: 'postgres://vioi_mail@localhost/vioi', VIOI_MAILER: 'memory' };

test('valid dev config loads with secure cookies by default', () => {
  const c = loadConfig(ok);
  assert.equal(c.config.cookieSecure, true);
  assert.equal(c.config.trustProxyHops, 0);
  assert.equal('pepper' in c.config || 'totpKey' in c.config, false);   // no auth secret in the API process
});
const resend = { VIOI_MAILER: 'resend', RESEND_API_KEY: 're_test_0123456789', VIOI_MAIL_FROM: 'Vioi <no-reply@vioi.app>' };
test('production fails closed without a real mailer', () => {
  assert.throws(() => loadConfig({ ...ok, NODE_ENV: 'production' }), ConfigError);
  assert.throws(() => loadConfig({ ...ok, NODE_ENV: 'production', VIOI_MAILER: 'memory' }), ConfigError);
});
test('production starts with the Resend mailer and validates its settings without echoing the key', () => {
  const c = loadConfig({ ...ok, ...resend, NODE_ENV: 'production', VIOI_MAIL_REPLY_TO: 'hello@vioi.app' });
  assert.equal(c.mailer, 'resend');
  assert.deepEqual(c.resend, { apiKey: resend.RESEND_API_KEY, from: resend.VIOI_MAIL_FROM, replyTo: 'hello@vioi.app' });
  for (const bad of [{ RESEND_API_KEY: undefined }, { RESEND_API_KEY: 'sk_live_whatever' }, { VIOI_MAIL_FROM: undefined }, { VIOI_MAIL_FROM: 'not an address' }, { VIOI_MAIL_REPLY_TO: 'x' }]) {
    try { loadConfig({ ...ok, ...resend, ...bad, NODE_ENV: 'production' }); assert.fail('accepted'); }
    catch (e) { assert.ok(e instanceof ConfigError); assert.ok(!String((e as Error).message).includes('sk_live_whatever')); }
  }
});
test('missing or unsafe settings fail closed', () => {
  for (const env of [
    { ...ok, DATABASE_URL: undefined }, { ...ok, VIOI_MAILER: undefined }, { ...ok, MAILER_DATABASE_URL: undefined },
    { ...ok, MAILER_DATABASE_URL: ok.DATABASE_URL }, { ...ok, VIOI_TRUST_PROXY_HOPS: '9' },
    { ...ok, VIOI_OTP_TTL: '5' }, { ...ok, VIOI_SESSION_TTL: '1e9' },
  ]) assert.throws(() => loadConfig(env), ConfigError, JSON.stringify(Object.keys(env)));
});

test('console mailer is accepted for local development only', () => {
  assert.equal(loadConfig({ ...ok, VIOI_MAILER: 'console', VIOI_ALLOW_DEV_MAILER: '1' }).mailer, 'console');
  assert.throws(() => loadConfig({ ...ok, VIOI_MAILER: 'console' }), /VIOI_ALLOW_DEV_MAILER/);
  assert.throws(() => loadConfig({ ...ok, NODE_ENV: 'production', VIOI_MAILER: 'console', VIOI_ALLOW_DEV_MAILER: '1' }));
  assert.throws(() => loadConfig({ ...ok, VIOI_MAILER: 'resend' }));   // no key
  assert.throws(() => loadConfig({ ...ok, VIOI_MAILER: 'smtp' }));
});
test('AI suggestions are off without ANTHROPIC_API_KEY, and a malformed key stops startup without being echoed', () => {
  assert.equal(loadConfig(ok).anthropicApiKey, null);
  assert.equal(loadConfig({ ...ok, ANTHROPIC_API_KEY: '' }).anthropicApiKey, null);
  const key = 'sk-ant-api03-' + 'x'.repeat(40);
  assert.equal(loadConfig({ ...ok, ANTHROPIC_API_KEY: key }).anthropicApiKey, key);
  try { loadConfig({ ...ok, ANTHROPIC_API_KEY: 'sk-wrong-secretvalue' }); assert.fail('accepted'); }
  catch (e) { assert.ok(e instanceof ConfigError); assert.ok(!String((e as Error).message).includes('secretvalue')); }
});
