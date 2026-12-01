// The API embedded in the web app for Vercel (one project, same origin, so session cookies stay SameSite=Strict
// and HttpOnly with no CORS). Each function instance builds the Fastify app once and forwards /v1/* to it with
// inject(). The database is reached only through the two runtime logins; owner credentials stay in the build.
import pg from 'pg';
import { AnthropicCategorizer, AppleStoreVerifier, SENDER_MAP, buildApp, drainOutbox, loadConfig, pgDatabase, pgMailerDatabase, ResendMailer, MemoryMailer, type Database, type Mailer, type MailerDatabase } from '@vioi/api';
import type { FastifyInstance } from 'fastify';
import { publishedJobs } from '../jobs.ts';

export const embedded = () => process.env.VIOI_EMBEDDED_API === '1';

/** Swaps the owner credentials in the integration's pooled URL for a runtime login. */
export function loginUrl(baseUrl: string, user: string, password: string): string {
  const u = new URL(baseUrl);
  u.username = encodeURIComponent(user); u.password = encodeURIComponent(password);
  return u.toString();
}

interface Runtime { app: FastifyInstance; db: Database; mailDb: MailerDatabase; mailer: Mailer }
let runtime: Promise<Runtime> | null = null;

async function start(): Promise<Runtime> {
  const env = process.env;
  const base = env.DATABASE_URL;
  if (!base) throw new Error('DATABASE_URL is not configured');
  const appPw = env.VIOI_DB_APP_PASSWORD, mailPw = env.VIOI_DB_MAILER_PASSWORD;
  if (!appPw || !mailPw) throw new Error('runtime database passwords are not configured');
  const { config, databaseUrl, mailerDatabaseUrl, resend, anthropicApiKey, appleAppId } = loadConfig({
    ...env,
    DATABASE_URL: loginUrl(base, 'vioi_api', appPw),
    MAILER_DATABASE_URL: loginUrl(base, 'vioi_mail_login', mailPw),
  });
  // small pools: many short-lived instances share Neon's pooler
  const db = pgDatabase(new pg.Pool({ connectionString: databaseUrl, max: 3, idleTimeoutMillis: 5_000 }));
  const mailDb = pgMailerDatabase(new pg.Pool({ connectionString: mailerDatabaseUrl, max: 1, idleTimeoutMillis: 5_000 }));
  const mailer: Mailer = resend ? new ResendMailer({ ...resend, otpMinutes: Math.round(config.otpTtlSeconds / 60), senders: env.VIOI_MAIL_LEGACY_SENDER === '1' ? null : SENDER_MAP, unsubscribeSecret: config.unsubscribeSecret ?? null }) : new MemoryMailer();
  // opt-in AI category suggestions; off when ANTHROPIC_API_KEY is not set
  const categorizer = anthropicApiKey ? new AnthropicCategorizer(anthropicApiKey, m => console.warn(m)) : undefined;
  const storeVerifier = appleAppId ? new AppleStoreVerifier(appleAppId) : undefined;
  // openings the apply endpoint accepts: published and not past their closing date
  // (re-evaluated per request, so a long-lived instance stops accepting a role after its closing date)
  const jobs = () => { const today = new Date().toISOString().slice(0, 10); return Object.fromEntries(publishedJobs().filter(j => !j.validThrough || j.validThrough >= today).map(j => [j.slug, j.title])); };
  const app = buildApp({ db, config, jobs, ...(categorizer ? { categorizer } : {}), ...(storeVerifier ? { storeVerifier } : {}) });
  await app.ready();
  return { app, db, mailDb, mailer };
}

export function api(): Promise<Runtime> {
  if (!runtime) runtime = start().catch(e => { runtime = null; throw e; });
  return runtime;
}

/** Sends queued mail (sign-in codes). Called right after an auth request and by the minute cron as a backstop. */
export async function drainMail(): Promise<{ sent: number; failed: number }> {
  const { mailDb, mailer } = await api();
  return drainOutbox(mailDb, mailer, 20);
}
