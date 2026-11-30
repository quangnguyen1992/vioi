import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { loadConfig, ConfigError } from '../src/config.ts';

const ok = { DATABASE_URL: 'postgres://vioi_api@localhost/vioi', VIOI_MAILER: 'memory', VIOI_OTP_PEPPER: randomBytes(32).toString('base64'), VIOI_TOTP_KEY: randomBytes(32).toString('base64') };

test('valid dev config loads with secure cookies by default', () => {
  const c = loadConfig(ok);
  assert.equal(c.config.cookieSecure, true);
  assert.equal(c.config.totpKey.length, 32);
});
test('production fails closed without a real mailer', () => {
  assert.throws(() => loadConfig({ ...ok, NODE_ENV: 'production' }), ConfigError);
});
test('missing or weak secrets fail closed', () => {
  for (const env of [
    { ...ok, DATABASE_URL: undefined }, { ...ok, VIOI_MAILER: undefined }, { ...ok, VIOI_OTP_PEPPER: undefined },
    { ...ok, VIOI_OTP_PEPPER: randomBytes(16).toString('base64') }, { ...ok, VIOI_TOTP_KEY: randomBytes(31).toString('base64') },
    { ...ok, VIOI_TOTP_KEY: 'not base64 !!' }, { ...ok, VIOI_OTP_TTL: '5' }, { ...ok, VIOI_SESSION_TTL: '1e9' },
  ]) assert.throws(() => loadConfig(env), ConfigError, JSON.stringify(Object.keys(env)));
});
