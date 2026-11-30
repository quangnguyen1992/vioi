// Production configuration from the environment. Fails closed: any missing setting, or a missing
// production mailer, stops startup. Secrets are never logged.
import type { Config } from './app.ts';

export class ConfigError extends Error {}

function int(env: NodeJS.ProcessEnv, name: string, dflt: number, min: number, max: number) {
  const v = env[name];
  if (v === undefined) return dflt;
  if (!/^\d+$/.test(v) || Number(v) < min || Number(v) > max) throw new ConfigError(`${name} must be an integer in [${min}, ${max}]`);
  return Number(v);
}

export function loadConfig(env: NodeJS.ProcessEnv): { config: Config; databaseUrl: string; mailerDatabaseUrl: string; port: number; mailer: 'memory' | 'console' } {
  const production = env.NODE_ENV === 'production';
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) throw new ConfigError('DATABASE_URL is required');
  // the outbox is drained by a different login (member of vioi_mailer only); it must not reuse the API login
  const mailerDatabaseUrl = env.MAILER_DATABASE_URL;
  if (!mailerDatabaseUrl) throw new ConfigError('MAILER_DATABASE_URL is required');
  if (mailerDatabaseUrl === databaseUrl) throw new ConfigError('MAILER_DATABASE_URL must use a separate login');
  // M6 adds the Google Workspace mailer behind owner authorization. Until then production cannot start.
  if (production) throw new ConfigError('no production mailer is configured (M6, needs owner authorization)');
  if (env.VIOI_MAILER !== 'memory' && env.VIOI_MAILER !== 'console') throw new ConfigError('VIOI_MAILER must be memory or console (local development only)');
  // console prints sign-in codes; it needs a second, explicit opt-in so an unset NODE_ENV cannot enable it (M2 review #8)
  if (env.VIOI_MAILER === 'console' && env.VIOI_ALLOW_DEV_MAILER !== '1') throw new ConfigError('VIOI_MAILER=console requires VIOI_ALLOW_DEV_MAILER=1');
  const config: Config = {
    sessionTtlSeconds: int(env, 'VIOI_SESSION_TTL', 30 * 86400, 300, 7_776_000),
    adminSessionTtlSeconds: int(env, 'VIOI_ADMIN_SESSION_TTL', 8 * 3600, 300, 43_200),
    otpTtlSeconds: int(env, 'VIOI_OTP_TTL', 600, 60, 900),
    cookieSecure: env.VIOI_COOKIE_INSECURE !== '1',
    authRatePerMinute: int(env, 'VIOI_AUTH_RATE', 20, 1, 10_000),
    trustProxyHops: int(env, 'VIOI_TRUST_PROXY_HOPS', 0, 0, 5),
  };
  return { config, databaseUrl, mailerDatabaseUrl, port: int(env, 'PORT', 8787, 1, 65535), mailer: env.VIOI_MAILER as 'memory' | 'console' };
}
