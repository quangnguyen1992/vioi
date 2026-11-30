// Admin identity: email OTP + TOTP, both verified inside the database (admin_sign_in), then an admin session in an HttpOnly
// cookie scoped to /v1/admin. Admin accounts are provisioned only by scripts/admin-create.mjs (owner DB rights).
// Responses never reveal whether an address is an admin.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Database } from '../db.ts';
import type { Config, RateCheck } from '../app.ts';
import { CSRF_HEADER } from '../app.ts';
import { newToken, sha256 } from '../crypto.ts';
import { ApiError } from '../errors.ts';

export const ADMIN_COOKIE = 'vioi_admin';
const EMAIL = '^[^@\\s]{1,64}@[^@\\s]+\\.[^@\\s]{2,}$';

function adminToken(req: FastifyRequest) {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === ADMIN_COOKIE) {
      const v = part.slice(i + 1).trim();
      return /^[A-Za-z0-9_-]{43}$/.test(v) ? v : null;
    }
  }
  return null;
}

/** Resolves the admin session cookie (CSRF header required on unsafe methods) to { admin_id, role, tokenHash }, or throws 401/403. */
export function adminAuth(db: Database) {
  return async (req: FastifyRequest) => {
    if (!['GET', 'HEAD'].includes(req.method) && req.headers[CSRF_HEADER] !== '1') throw new ApiError(403, 'csrf');
    const t = adminToken(req);
    if (!t) throw new ApiError(401, 'unauthenticated');
    const h = sha256(t);
    const [r] = await db.tx(null, q => q.query<{ admin_id: string; role: string }>('select * from admin_session_resolve($1)', [h]));
    if (!r) throw new ApiError(401, 'unauthenticated');
    return { ...r, tokenHash: h };
  };
}

export function adminRoutes(app: FastifyInstance, d: { db: Database; config: Config; rate: (r: FastifyRequest, email?: string) => void; dbRate: (c: RateCheck[]) => Promise<void> }) {
  const { db, config, rate, dbRate } = d;
  const cookie = (v: string, maxAge: number) => `${ADMIN_COOKIE}=${v}; Path=/v1/admin; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${config.cookieSecure ? '; Secure' : ''}`;
  const requireAdmin = adminAuth(db);

  app.post('/v1/admin/auth/start', {
    schema: { body: { type: 'object', additionalProperties: false, required: ['email'], properties: { email: { type: 'string', maxLength: 254, pattern: EMAIL } } } },
  }, async req => {
    const email = (req.body as { email: string }).email.trim().toLowerCase();
    rate(req, email);
    await dbRate([['admin.start.ip', req.ip], ['admin.start.email', email]]);
    // admins and non-admins get the same response and the same rate limit (a decoy challenge is recorded)
    const id = await db.tx(null, async q => (await q.query<{ id: string }>('select auth_challenge_issue($1,$2,$3) id',
      ['admin', email, config.otpTtlSeconds]))[0]!.id);
    return { challengeId: id, expiresIn: config.otpTtlSeconds };
  });

  app.post('/v1/admin/auth/verify', {
    schema: { body: { type: 'object', additionalProperties: false, required: ['challengeId', 'email', 'code', 'totp'], properties: {
      challengeId: { type: 'string', format: 'uuid' }, email: { type: 'string', maxLength: 254, pattern: EMAIL },
      code: { type: 'string', pattern: '^\\d{6}$' }, totp: { type: 'string', pattern: '^\\d{6}$' } } } },
  }, async (req, reply) => {
    rate(req);
    const b = req.body as { challengeId: string; email: string; code: string; totp: string };
    const email = b.email.trim().toLowerCase();
    await dbRate([['admin.verify.ip', req.ip], ['admin.verify.email', email], ['admin.verify.chal', b.challengeId]]);
    const token = newToken();
    // one transaction: a correct email code is consumed even if the TOTP is wrong (the function returns no row)
    const [r] = await db.tx(null, q => q.query<{ session_id: string; role: string }>('select * from admin_sign_in($1,$2,$3,$4,$5,$6)',
      [b.challengeId, email, b.code, b.totp, sha256(token), config.adminSessionTtlSeconds]));
    if (!r) throw new ApiError(401, 'invalid_code');
    reply.header('set-cookie', cookie(token, config.adminSessionTtlSeconds));
    return { ok: true };
  });

  app.get('/v1/admin/me', async req => { const a = await requireAdmin(req); return { adminId: a.admin_id, role: a.role }; });

  app.post('/v1/admin/auth/logout', async (req, reply) => {
    const a = await requireAdmin(req);
    await db.tx(null, q => q.query('select admin_session_revoke($1)', [a.tokenHash]));
    reply.header('set-cookie', cookie('', 0));
    return { ok: true };
  });

  app.get('/v1/admin/audit', {
    schema: { querystring: { type: 'object', additionalProperties: false, properties: { limit: { type: 'integer', minimum: 1, maximum: 500 } } } },
  }, async req => {
    const a = await requireAdmin(req);
    const rows = await db.tx(null, q => q.query('select id::text, at, actor_user_id, actor_admin_id, action, target, meta from admin_audit_recent($1,$2)', [a.tokenHash, (req.query as { limit?: number }).limit ?? 100]));
    return { events: rows };
  });
}
