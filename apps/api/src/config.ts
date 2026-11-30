// Production configuration from the environment. Fails closed: any missing or weak secret, or a missing
// production mailer, stops startup. Secrets are never logged.
import type { Config } from './app.ts';

export class ConfigError extends Error {}

function key(env: NodeJS.ProcessEnv, name: string, exact?: number) {
  const v = env[name];
  if (!v) throw new ConfigError(`${name} is required`);
  const b = Buffer.from(v, 'base64');
  if (b.toString('base64').replace(/=+$/, '') !== v.replace(/=+$/, '')) throw new ConfigError(`${name} must be base64`);
  if (exact ? b.length !== exact : b.length < 32) throw new ConfigError(`${name} must be ${exact ?? 'at least 32'} bytes`);
  return b;
}
function int(env: NodeJS.ProcessEnv, name: string, dflt: number, min: number, max: number) {
  const v = env[name];
  if (v === undefined) return dflt;
  if (!/^\d+$/.test(v) || Number(v) < min || Number(v) > max) throw new ConfigError(`${name} must be an integer in [${min}, ${max}]`);
  return Number(v);
}

export function loadConfig(env: NodeJS.ProcessEnv): { config: Config; databaseUrl: string; port: number; mailer: 'memory' } {
  const production = env.NODE_ENV === 'production';
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) throw new ConfigError('DATABASE_URL is required');
  // M6 adds the Google Workspace mailer behind owner authorization. Until then production cannot start.
  if (production) throw new ConfigError('no production mailer is configured (M6, needs owner authorization)');
  if (env.VIOI_MAILER !== 'memory') throw new ConfigError('VIOI_MAILER=memory is required outside production');
  const config: Config = {
    pepper: key(env, 'VIOI_OTP_PEPPER'),
    totpKey: key(env, 'VIOI_TOTP_KEY', 32),
    sessionTtlSeconds: int(env, 'VIOI_SESSION_TTL', 30 * 86400, 300, 7_776_000),
    adminSessionTtlSeconds: int(env, 'VIOI_ADMIN_SESSION_TTL', 8 * 3600, 300, 43_200),
    otpTtlSeconds: int(env, 'VIOI_OTP_TTL', 600, 60, 900),
    cookieSecure: env.VIOI_COOKIE_INSECURE !== '1',
    authRatePerMinute: int(env, 'VIOI_AUTH_RATE', 20, 1, 10_000),
  };
  return { config, databaseUrl, port: int(env, 'PORT', 8787, 1, 65535), mailer: 'memory' };
}
