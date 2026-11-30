// Production configuration from the environment. Fails closed: any missing setting, or a production
// start without the real mailer, stops startup. Secrets are never logged.
import type { Config } from './app.ts';

export class ConfigError extends Error {}

function int(env: NodeJS.ProcessEnv, name: string, dflt: number, min: number, max: number) {
  const v = env[name];
  if (v === undefined) return dflt;
  if (!/^\d+$/.test(v) || Number(v) < min || Number(v) > max) throw new ConfigError(`${name} must be an integer in [${min}, ${max}]`);
  return Number(v);
}

export interface ResendSettings { apiKey: string; from: string; replyTo: string | null }
export type MailerKind = 'memory' | 'console' | 'resend';
const SENDER = /^([^<>@\s][^<>]{0,60} <)?[a-z0-9._-]{1,64}@[a-z0-9.-]+\.[a-z]{2,}>?$/i;

export function loadConfig(env: NodeJS.ProcessEnv): { config: Config; databaseUrl: string; mailerDatabaseUrl: string; port: number; mailer: MailerKind; resend: ResendSettings | null; anthropicApiKey: string | null; appleAppId: number | null } {
  const production = env.NODE_ENV === 'production';
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) throw new ConfigError('DATABASE_URL is required');
  // the outbox is drained by a different login (member of vioi_mailer only); it must not reuse the API login
  const mailerDatabaseUrl = env.MAILER_DATABASE_URL;
  if (!mailerDatabaseUrl) throw new ConfigError('MAILER_DATABASE_URL is required');
  if (mailerDatabaseUrl === databaseUrl) throw new ConfigError('MAILER_DATABASE_URL must use a separate login');
  // Real sending (Resend) was authorised by the owner on 2026-11-30. Production accepts only the real mailer.
  const kind = env.VIOI_MAILER;
  if (kind !== 'memory' && kind !== 'console' && kind !== 'resend') throw new ConfigError('VIOI_MAILER must be resend, memory or console');
  if (production && kind !== 'resend') throw new ConfigError('production requires VIOI_MAILER=resend');
  let resend: ResendSettings | null = null;
  if (kind === 'resend') {
    const apiKey = env.RESEND_API_KEY, from = env.VIOI_MAIL_FROM, replyTo = env.VIOI_MAIL_REPLY_TO ?? null;
    if (!apiKey || !/^re_[A-Za-z0-9_-]{8,}$/.test(apiKey)) throw new ConfigError('RESEND_API_KEY is missing or malformed');   // value never echoed
    if (!from || !SENDER.test(from)) throw new ConfigError('VIOI_MAIL_FROM must be an address like "Vioi <no-reply@vioi.app>"');
    if (replyTo !== null && !SENDER.test(replyTo)) throw new ConfigError('VIOI_MAIL_REPLY_TO must be an email address');
    resend = { apiKey, from, replyTo };
  }
  // console prints sign-in codes; it needs a second, explicit opt-in so an unset NODE_ENV cannot enable it (M2 review #8)
  if (env.VIOI_MAILER === 'console' && env.VIOI_ALLOW_DEV_MAILER !== '1') throw new ConfigError('VIOI_MAILER=console requires VIOI_ALLOW_DEV_MAILER=1');
  const unsub = env.VIOI_UNSUBSCRIBE_SECRET;
  if (unsub !== undefined && unsub.length < 32) throw new ConfigError('VIOI_UNSUBSCRIBE_SECRET must be at least 32 characters');
  // AI category suggestions are optional: no key means the feature is off (fail closed), a malformed key stops startup
  const anthropicApiKey = env.ANTHROPIC_API_KEY || null;
  if (anthropicApiKey !== null && !/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(anthropicApiKey)) throw new ConfigError('ANTHROPIC_API_KEY is malformed');   // value never echoed
  // App Store purchases: the numeric Apple ID of the iPhone app (public). Absent: purchase endpoints answer 503.
  const appleId = env.VIOI_APPLE_APP_ID || null;
  if (appleId !== null && !/^\d{6,12}$/.test(appleId)) throw new ConfigError('VIOI_APPLE_APP_ID must be the numeric App Store app id');
  const config: Config = {
    ...(unsub ? { unsubscribeSecret: unsub } : {}),
    sessionTtlSeconds: int(env, 'VIOI_SESSION_TTL', 30 * 86400, 300, 7_776_000),
    adminSessionTtlSeconds: int(env, 'VIOI_ADMIN_SESSION_TTL', 8 * 3600, 300, 43_200),
    otpTtlSeconds: int(env, 'VIOI_OTP_TTL', 600, 60, 900),
    cookieSecure: env.VIOI_COOKIE_INSECURE !== '1',
    authRatePerMinute: int(env, 'VIOI_AUTH_RATE', 20, 1, 10_000),
    trustProxyHops: int(env, 'VIOI_TRUST_PROXY_HOPS', 0, 0, 5),
    rateScale: int(env, 'VIOI_RATE_SCALE', 1, 1, 1000),
  };
  return { config, databaseUrl, mailerDatabaseUrl, port: int(env, 'PORT', 8787, 1, 65535), mailer: kind, resend, anthropicApiKey, appleAppId: appleId === null ? null : Number(appleId) };
}
