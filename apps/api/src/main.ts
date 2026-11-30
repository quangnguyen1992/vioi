// Local/dev entry point. Production startup is refused until a real mailer exists (see config.ts).
import pg from 'pg';
import { buildApp } from './app.ts';
import { loadConfig } from './config.ts';
import { pgDatabase } from './db.ts';
import { ConsoleMailer, MemoryMailer } from './mailer.ts';
import { drainOutbox, pgMailerDatabase } from './mail-worker.ts';

const { config, databaseUrl, mailerDatabaseUrl, port, mailer: mailerKind } = loadConfig(process.env);
const db = pgDatabase(new pg.Pool({ connectionString: databaseUrl, max: 10 }));
const mailDb = pgMailerDatabase(new pg.Pool({ connectionString: mailerDatabaseUrl, max: 2 }));
const mailer = mailerKind === 'console' ? new ConsoleMailer() : new MemoryMailer();
const app = buildApp({ db, config });
setInterval(() => { drainOutbox(mailDb, mailer).catch(e => console.error('outbox drain failed', (e as Error).message)); }, 2000).unref();
await app.listen({ port, host: '127.0.0.1' });
console.log(`vioi api on http://127.0.0.1:${port} (${mailerKind} mailer: codes are not emailed)`);
