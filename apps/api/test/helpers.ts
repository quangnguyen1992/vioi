// Test harness: fresh PGlite with all migrations, the runtime login, the real Fastify app, an in-memory mailer.
import { PGlite } from '@electric-sql/pglite';
import { randomBytes } from 'node:crypto';
import { migrations } from '@vioi/db';
import { buildApp, type Config } from '../src/app.ts';
import { pgliteDatabase, createPgliteRuntimeLogin } from '../src/db.ts';
import { MemoryMailer } from '../src/mailer.ts';
import { base32, hotp, seal } from '../src/crypto.ts';

export async function harness(over: Partial<Config> = {}) {
  const pg = new PGlite();
  for (const m of await migrations()) await pg.exec(m.sql);
  await createPgliteRuntimeLogin(pg);
  const mailer = new MemoryMailer();
  const config: Config = { pepper: randomBytes(32), totpKey: randomBytes(32), sessionTtlSeconds: 3600, adminSessionTtlSeconds: 3600,
    otpTtlSeconds: 600, cookieSecure: true, authRatePerMinute: 1000, ...over };
  const app = buildApp({ db: pgliteDatabase(pg), mailer, config });
  await app.ready();

  async function signIn(email: string, client: 'web' | 'app' = 'app') {
    const s = await app.inject({ method: 'POST', url: '/v1/auth/email/start', payload: { email } });
    if (s.statusCode !== 200) throw new Error(`start ${s.statusCode} ${s.body}`);
    const code = mailer.last(email)!.vars.code!;
    const v = await app.inject({ method: 'POST', url: '/v1/auth/email/verify', payload: { challengeId: s.json().challengeId, email, code, client } });
    if (v.statusCode !== 200) throw new Error(`verify ${v.statusCode} ${v.body}`);
    const me = client === 'app'
      ? await app.inject({ url: '/v1/me', headers: { authorization: `Bearer ${v.json().token}` } }) : null;
    return { res: v, token: v.json().token as string | undefined, cookie: String(v.headers['set-cookie'] ?? '').split(';')[0], household: me?.json().households[0].id as string, userId: v.json().userId as string };
  }
  /** Owner-level query. PGlite quirk: SET LOCAL SESSION AUTHORIZATION outlives the transaction, so switch back explicitly. */
  const owner = async <T = any>(sql: string, params: unknown[] = []) => { await pg.exec('set session authorization postgres'); return (await pg.query<T>(sql, params)).rows; };
  const bearer = (t: string) => ({ authorization: `Bearer ${t}` });

  /** Provisions an admin as the database owner (what scripts/admin-create.mjs does). */
  async function createAdmin(email: string, role = 'owner') {
    const secret = randomBytes(20);
    await owner(`insert into admin_users(email, role, totp_secret_enc) values ($1,$2,$3)`, [email, role, seal(config.totpKey, secret)]);
    return { secret, base32: base32(secret) };
  }
  const totpAt = (secret: Buffer, ms: number) => hotp(secret, BigInt(Math.floor(ms / 30_000)));
  return { pg, owner, app, mailer, config, signIn, bearer, createAdmin, totpAt, close: async () => { await app.close(); await pg.close(); } };
}
