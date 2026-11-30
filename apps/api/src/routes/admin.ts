// Admin identity: email OTP (first factor) + TOTP (second factor), then an admin session in an HttpOnly
// cookie scoped to /v1/admin. Admin accounts are provisioned only by scripts/admin-create.mjs (owner DB rights).
// Responses never reveal whether an address is an admin.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Database } from '../db.ts';
import type { Mailer } from '../mailer.ts';
import type { Config } from '../app.ts';
import { CSRF_HEADER } from '../app.ts';
import { newOtp, newToken, open, otpHash, sha256, totpStep } from '../crypto.ts';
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

export function adminRoutes(app: FastifyInstance, d: { db: Database; mailer: Mailer; config: Config; rate: (r: FastifyRequest) => void; now: () => number }) {
  const { db, mailer, config, rate, now } = d;
  const cookie = (v: string, maxAge: number) => `${ADMIN_COOKIE}=${v}; Path=/v1/admin; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${config.cookieSecure ? '; Secure' : ''}`;
  const requireAdmin = async (req: FastifyRequest) => {
    if (!['GET', 'HEAD'].includes(req.method) && req.headers[CSRF_HEADER] !== '1') throw new ApiError(403, 'csrf');
    const t = adminToken(req);
    if (!t) throw new ApiError(401, 'unauthenticated');
    const h = sha256(t);
    const [r] = await db.tx(null, q => q.query<{ admin_id: string; role: string }>('select * from admin_session_resolve($1)', [h]));
    if (!r) throw new ApiError(401, 'unauthenticated');
    return { ...r, tokenHash: h };
  };

  app.post('/v1/admin/auth/start', {
    schema: { body: { type: 'object', additionalProperties: false, required: ['email'], properties: { email: { type: 'string', maxLength: 254, pattern: EMAIL } } } },
  }, async req => {
    rate(req);
    const email = (req.body as { email: string }).email.trim().toLowerCase(), code = newOtp();
    const id = await db.tx(null, async q => (await q.query<{ id: string | null }>('select auth_challenge_issue($1,$2,$3,$4) id',
      ['admin', email, otpHash(config.pepper, 'admin', email, code), config.otpTtlSeconds]))[0]!.id);
    if (id) await mailer.send({ to: email, template: 'admin-otp', vars: { code } });
    // same shape whether or not the address is an admin: a random id that will simply never verify
    return { challengeId: id ?? crypto.randomUUID(), expiresIn: config.otpTtlSeconds };
  });

  app.post('/v1/admin/auth/verify', {
    schema: { body: { type: 'object', additionalProperties: false, required: ['challengeId', 'email', 'code', 'totp'], properties: {
      challengeId: { type: 'string', format: 'uuid' }, email: { type: 'string', maxLength: 254, pattern: EMAIL },
      code: { type: 'string', pattern: '^\\d{6}$' }, totp: { type: 'string', pattern: '^\\d{6}$' } } } },
  }, async (req, reply) => {
    rate(req);
    const b = req.body as { challengeId: string; email: string; code: string; totp: string };
    const email = b.email.trim().toLowerCase();
    // first factor in its own transaction: a wrong code is counted, a right one consumes the challenge
    const [ff] = await db.tx(null, q => q.query<{ admin_id: string; totp_secret_enc: Buffer | Uint8Array }>(
      'select * from admin_first_factor($1,$2)', [b.challengeId, otpHash(config.pepper, 'admin', email, b.code)]));
    if (!ff) throw new ApiError(401, 'invalid_code');
    let secret: Buffer;
    try { secret = open(config.totpKey, Buffer.from(ff.totp_secret_enc)); } catch { throw new ApiError(500, 'internal'); }
    const step = totpStep(secret, b.totp, now());
    if (step === null) throw new ApiError(401, 'invalid_code');
    const token = newToken();
    await db.tx(null, q => q.query('select admin_sign_in($1,$2,$3,$4,$5)', [b.challengeId, ff.admin_id, step.toString(), sha256(token), config.adminSessionTtlSeconds]));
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
