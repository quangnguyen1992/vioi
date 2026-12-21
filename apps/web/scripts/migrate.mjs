// Applies packages/db/migrations to the production database at build time, then (re)creates the two runtime
// logins. Runs as the database owner (the Neon integration's direct URL), which only the build sees; the
// running app connects as vioi_api / vioi_mail_login and never holds owner credentials.
//
// Safety: one advisory lock, one transaction per migration, a checksum per applied file (an edited migration
// stops the build), and the runtime-role guard checked again for both logins at the end. Passwords and URLs
// are never printed.
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(here, '..', '..', '..', 'packages', 'db', 'migrations');
const env = process.env;
const ownerUrl = env.DATABASE_URL_UNPOOLED ?? env.POSTGRES_URL_NON_POOLING;
const production = env.VERCEL_ENV === 'production';

if (env.VIOI_EMBEDDED_API !== '1') { console.log('migrate: embedded API off, skipping'); process.exit(0); }
if (!ownerUrl) {
  if (production) { console.error('migrate: no owner database URL in a production build'); process.exit(1); }
  console.log('migrate: no database configured for this environment, skipping'); process.exit(0);
}

const LOGINS = [
  { login: 'vioi_api', role: 'vioi_app', secret: 'VIOI_DB_APP_PASSWORD' },
  { login: 'vioi_mail_login', role: 'vioi_mailer', secret: 'VIOI_DB_MAILER_PASSWORD' },
];
for (const l of LOGINS) {
  const pw = env[l.secret];
  if (!pw || pw.length < 32) { console.error(`migrate: ${l.secret} missing or shorter than 32 characters`); process.exit(1); }
}

const files = (await readdir(dir)).filter(f => /^\d{4}_.*\.sql$/.test(f)).sort();
const client = new pg.Client({ connectionString: ownerUrl, application_name: 'vioi-migrate' });
await client.connect();
try {
  await client.query(`select pg_advisory_lock(hashtext('vioi-migrate'))`);
  await client.query(`create schema if not exists vioi_meta`);
  await client.query(`revoke all on schema vioi_meta from public`);
  await client.query(`create table if not exists vioi_meta.migrations (name text primary key, sha256 text not null, applied_at timestamptz not null default now())`);
  const applied = new Map((await client.query('select name, sha256 from vioi_meta.migrations')).rows.map(r => [r.name, r.sha256]));
  if (applied.size === 0) {
    const { rows } = await client.query(`select count(*)::int as n from pg_catalog.pg_tables where schemaname = 'public'`);
    if (rows[0].n > 0) throw new Error('public schema has tables but no migration history; refusing to guess');
  }
  for (const name of files) {
    const sql = await readFile(path.join(dir, name), 'utf8');
    const sum = createHash('sha256').update(sql).digest('hex');
    if (applied.has(name)) {
      if (applied.get(name) !== sum) throw new Error(`${name} changed after it was applied; add a new migration instead`);
      continue;
    }
    await client.query('begin');
    try {
      await client.query(sql);
      await client.query('insert into vioi_meta.migrations(name, sha256) values ($1, $2)', [name, sum]);
      await client.query('commit');
      console.log(`migrate: applied ${name}`);
    } catch (e) { await client.query('rollback').catch(() => undefined); throw new Error(`${name}: ${e.message}`); }
  }

  for (const l of LOGINS) {
    const exists = (await client.query('select 1 from pg_catalog.pg_roles where rolname = $1', [l.login])).rowCount > 0;
    // a non-superuser owner may not restate attributes on ALTER; the guard below rejects any unsafe attribute
    const ddl = exists ? `alter role %I with login password %L`
      : `create role %I with login nosuperuser nocreatedb nocreaterole noreplication nobypassrls inherit password %L`;
    const { rows } = await client.query(`select format('${ddl}', $1::text, $2::text) as s`, [l.login, env[l.secret]]);
    await client.query(rows[0].s);
    await client.query(`select format('grant %I to %I', $1::text, $2::text) as s`, [l.role, l.login]).then(r => client.query(r.rows[0].s));
    const why = (await client.query('select public.runtime_role_violation($1) as why', [l.login])).rows[0].why;
    if (why) throw new Error(`${l.login}: ${why}`);
  }
  const sep = (await client.query(`select pg_catalog.pg_has_role('vioi_api', 'vioi_mailer', 'MEMBER') or pg_catalog.pg_has_role('vioi_mail_login', 'vioi_app', 'MEMBER') as bad`)).rows[0].bad;
  if (sep) throw new Error('runtime and mailer logins must stay separate');
  console.log(`migrate: ${files.length} migrations in place, runtime logins checked`);
} finally {
  await client.query(`select pg_advisory_unlock(hashtext('vioi-migrate'))`).catch(() => undefined);
  await client.end();
}
