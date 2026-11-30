// Standalone entry point (local development, or a container host). On Vercel the API runs inside the web app
// (apps/web/lib/server/api.ts) instead.
import pg from 'pg';
import { buildApp } from './app.ts';
import { loadConfig } from './config.ts';
import { AnthropicCategorizer } from './ai.ts';
import { AppleStoreVerifier } from './apple-store.ts';
import { pgDatabase } from './db.ts';
import { ConsoleMailer, MemoryMailer, ResendMailer } from './mailer.ts';
import { SENDER_MAP } from './email/senders.ts';
import { drainOutbox, pgMailerDatabase } from './mail-worker.ts';

const { config, databaseUrl, mailerDatabaseUrl, port, mailer: mailerKind, resend, anthropicApiKey, appleAppId } = loadConfig(process.env);
const db = pgDatabase(new pg.Pool({ connectionString: databaseUrl, max: 10 }));
const mailDb = pgMailerDatabase(new pg.Pool({ connectionString: mailerDatabaseUrl, max: 2 }));
const mailer = resend ? new ResendMailer({ ...resend, otpMinutes: Math.round(config.otpTtlSeconds / 60), senders: process.env.VIOI_MAIL_LEGACY_SENDER === '1' ? null : SENDER_MAP, unsubscribeSecret: config.unsubscribeSecret ?? null })
  : mailerKind === 'console' ? new ConsoleMailer() : new MemoryMailer();
const categorizer = anthropicApiKey ? new AnthropicCategorizer(anthropicApiKey, m => console.warn(m)) : undefined;
const storeVerifier = appleAppId ? new AppleStoreVerifier(appleAppId) : undefined;
const app = buildApp({ db, config, ...(categorizer ? { categorizer } : {}), ...(storeVerifier ? { storeVerifier } : {}) });
setInterval(() => { drainOutbox(mailDb, mailer).catch(e => console.error('outbox drain failed', (e as Error).message)); }, 2000).unref();
await app.listen({ port, host: '127.0.0.1' });
console.log(`vioi api on http://127.0.0.1:${port} (${mailerKind} mailer${resend ? '' : ': codes are not emailed'})`);
