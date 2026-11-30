// Local/dev entry point. Production startup is refused until a real mailer exists (see config.ts).
import pg from 'pg';
import { buildApp } from './app.ts';
import { loadConfig } from './config.ts';
import { pgDatabase } from './db.ts';
import { MemoryMailer } from './mailer.ts';

const { config, databaseUrl, port } = loadConfig(process.env);
const db = pgDatabase(new pg.Pool({ connectionString: databaseUrl, max: 10 }));
const app = buildApp({ db, mailer: new MemoryMailer(), config });
await app.listen({ port, host: '127.0.0.1' });
console.log(`vioi api on http://127.0.0.1:${port} (memory mailer: codes are not delivered)`);
