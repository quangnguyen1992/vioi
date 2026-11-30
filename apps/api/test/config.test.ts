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
test('production fails closed without a real mailer', () => {
  assert.throws(() => loadConfig({ ...ok, NODE_ENV: 'production' }), ConfigError);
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
  assert.throws(() => loadConfig({ ...ok, VIOI_MAILER: 'resend' }));
});
