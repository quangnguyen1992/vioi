// Vioi API (ADR-005: Fastify modular monolith). Trust boundaries:
//   client → API: untrusted JSON, validated by schema; auth by bearer token (mobile) or HttpOnly cookie (web,
//                 plus a custom CSRF header on unsafe methods and no CORS).
//   API → DB:     runtime login only; tenant isolation by RLS with app.user_id set per transaction.
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import type { Database, Q } from './db.ts';
import { newToken, sha256 } from './crypto.ts';
import { ApiError, toHttp } from './errors.ts';
import { adminRoutes } from './routes/admin.ts';
import { adminToolsRoutes } from './routes/admin-tools.ts';
import { applicationRoutes } from './routes/applications.ts';
import { ledgerRoutes } from './routes/ledger.ts';
import { moneyRoutes } from './routes/money.ts';
import { fxRoutes } from './routes/fx.ts';
import { householdRoutes } from './routes/households.ts';
import { assetRoutes } from './routes/assets.ts';
import { splitRoutes } from './routes/splits.ts';
import { calcRoutes } from './routes/calc.ts';
import { planningRoutes } from './routes/planning.ts';
import { siteRoutes } from './routes/site.ts';
import { accountRoutes } from './routes/account.ts';
import { emailRoutes } from './routes/email.ts';
import type { Categorizer } from './ai.ts';
import { billingRoutes, type StoreVerifier } from './routes/billing.ts';

// OTP codes, their pepper and TOTP seeds live only in the database (0002); the API holds no auth secret.
export interface Config {
  sessionTtlSeconds: number;      // consumer sessions
  adminSessionTtlSeconds: number;
  otpTtlSeconds: number;
  cookieSecure: boolean;
  /** Per-IP limit for unauthenticated auth endpoints (requests per minute). */
  authRatePerMinute: number;
  /** Number of trusted reverse-proxy hops in front of the API (0 = use the socket address). */
  trustProxyHops?: number;
  /** Multiplier on every shared (Postgres) rate limit below. 1 in production; tests raise it. */
  rateScale?: number;
  /** HMAC secret for marketing unsubscribe links (VIOI_UNSUBSCRIBE_SECRET, 32+ chars). Absent: the unsubscribe routes are off and marketing mail is refused. */
  unsubscribeSecret?: string;
  now?: () => number;
}
export interface Deps {
  db: Database; config: Config;
  /** Opt-in AI category suggestions (ai.ts). Absent: quick input uses history and rules only. */
  categorizer?: Categorizer;
  /** Published job openings (slug -> title) that /v1/site/apply accepts. Absent: every application is refused. */
  jobs?: Readonly<Record<string, string>> | (() => Readonly<Record<string, string>>);
  /** App Store signed-payload verifier (apple-store.ts). Absent: purchase endpoints answer 503. */
  storeVerifier?: StoreVerifier;
}

export interface Auth { userId: string; sessionId: string; via: 'bearer' | 'cookie' }
declare module 'fastify' {
  interface FastifyRequest { auth: Auth | null }
}

export const COOKIE = 'vioi_session';
export const CSRF_HEADER = 'x-vioi-csrf';
const EMAIL = '^[^@\\s]{1,64}@[^@\\s]+\\.[^@\\s]{2,}$';

function cookieValue(req: FastifyRequest, name: string) {
  const raw = req.headers.cookie;
  if (!raw) return null;
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) {
      try { return decodeURIComponent(part.slice(i + 1).trim()); } catch { return null; }   // malformed → no cookie
    }
  }
  return null;
}

/**
 * Shared rate limits (M7), enforced in Postgres by rate_limit_hit() (0008) so they hold across all instances.
 * Fixed windows; key = sha256 is taken in the database. This table is the authority; the in-process limiter
 * below is only a cheap first line. Limits are per window, multiplied by config.rateScale.
 *
 *   bucket              key            limit  window   used by
 *   auth.start.ip       client IP        30   15 min   POST /v1/auth/email/start
 *   auth.start.email    address          10   1 hour   (same; 0002 also caps codes at 5 per 15 min)
 *   auth.verify.ip      client IP        30   15 min   POST /v1/auth/email/verify
 *   auth.verify.email   address          15   15 min   (same)
 *   auth.verify.chal    challenge id     10   15 min   (same)
 *   admin.start.ip      client IP        10   15 min   POST /v1/admin/auth/start
 *   admin.start.email   address           5   1 hour   (same)
 *   admin.verify.ip     client IP        10   15 min   POST /v1/admin/auth/verify
 *   admin.verify.email  address          10   15 min   (same)
 *   admin.verify.chal   challenge id      8   15 min   (same)
 *   site.ip             client IP        10   1 hour   POST /v1/site/waitlist, /v1/site/contact
 *   site.email          address           5   1 hour   (same)
 *   site.apply.all      (one global key) 30   1 hour   POST /v1/site/apply, on top of site.ip/site.email
 *   calc.ip             client IP       300   10 min   public calculators
 *   me.delete.user      user id           5   1 hour   POST /v1/me/delete
 *   me.export.user      user id          10   1 hour   GET /v1/me/export (me_export() itself also caps at 5/hour)
 *   invite.accept.user  user id          10   1 hour   POST /v1/invites/accept
 *   invite.accept.ip    client IP        30   1 hour   (same)
 *   billing.user        user id          60   1 hour   POST /v1/billing/apple/transactions
 *   billing.ip          client IP       300   10 min   POST /v1/billing/apple/notifications (Apple's servers)
 */
const LIMITS = {
  'auth.start.ip': [30, 900], 'auth.start.email': [10, 3600],
  'auth.verify.ip': [30, 900], 'auth.verify.email': [15, 900], 'auth.verify.chal': [10, 900],
  'admin.start.ip': [10, 900], 'admin.start.email': [5, 3600],
  'admin.verify.ip': [10, 900], 'admin.verify.email': [10, 900], 'admin.verify.chal': [8, 900],
  'site.ip': [10, 3600], 'site.email': [5, 3600], 'site.apply.all': [30, 3600],
  'calc.ip': [300, 600],
  'me.delete.user': [5, 3600], 'me.export.user': [10, 3600],
  'invite.accept.user': [10, 3600], 'invite.accept.ip': [30, 3600],
  'billing.user': [60, 3600], 'billing.ip': [300, 600],
} as const satisfies Record<string, readonly [limit: number, windowSeconds: number]>;
export type RateBucket = keyof typeof LIMITS;
export type RateCheck = readonly [bucket: RateBucket, key: string];

/** Fixed-window per-key limiter (in-process, per instance: a cheap first line only; Postgres is the authority). */
function limiter(perMinute: number, now: () => number) {
  const hits = new Map<string, { at: number; n: number }>();
  return (key: string) => {
    const t = now(), w = hits.get(key);
    if (!w || t - w.at >= 60_000) {
      if (hits.size >= 50_000) for (const [k, v] of hits) if (t - v.at >= 60_000) hits.delete(k);   // evict expired only
      if (hits.size >= 50_000) return false;                                                       // fail closed when full
      hits.set(key, { at: t, n: 1 }); return true;
    }
    return ++w.n <= perMinute;
  };
}

export function buildApp({ db, config, categorizer, storeVerifier, jobs }: Deps): FastifyInstance {
  const now = config.now ?? Date.now;
  const hops = config.trustProxyHops ?? 0;   // trust exactly N reverse-proxy hops for the client IP
  const app = Fastify({ logger: false, bodyLimit: 1_048_576, trustProxy: hops > 0 ? (_addr: string, hop: number) => hop < hops : false, ajv: { customOptions: { removeAdditional: false, allErrors: false } } });
  const scale = config.rateScale ?? 1;
  /** Counts one hit per check in one short transaction of its own (so a later failure cannot roll the count back);
   * throws 429 with Retry-After when any is over its limit. Fails closed: a database error is a 500. */
  const dbRate = async (checks: RateCheck[]) => {
    const waits = await db.tx(null, async q => {
      const out: number[] = [];
      for (const [bucket, key] of checks) {
        const [limit, win] = LIMITS[bucket];
        const [r] = await q.query<{ w: number }>('select rate_limit_hit($1,$2,$3,$4) w', [bucket, key, limit * scale, win]);
        out.push(Number(r!.w));
      }
      return out;
    });
    const wait = Math.max(...waits);
    if (wait > 0) throw new ApiError(429, 'rate_limited', undefined, wait);
  };
  const allow = limiter(config.authRatePerMinute, now);
  // public calculators get their own bucket so calculator traffic can never lock anyone out of sign-in (M3 review #7)
  const allowCalc = limiter(config.authRatePerMinute, now);

  // public site forms: their own bucket too, so form spam cannot lock anyone out of sign-in or the calculators
  const allowSite = limiter(config.authRatePerMinute, now);

  app.decorateRequest('auth', null);
  app.setErrorHandler((err, _req, reply) => { const { status, body, headers } = toHttp(err); if (headers) reply.headers(headers); reply.code(status).send(body); });
  app.setNotFoundHandler((_req, reply) => { reply.code(404).send({ error: 'not_found' }); });
  app.addHook('onSend', async (_req, reply, payload) => {
    reply.header('cache-control', 'no-store');
    reply.header('x-content-type-options', 'nosniff');
    return payload;
  });

  // Resolve the caller. A cookie session must carry the CSRF header on unsafe methods.
  app.addHook('preHandler', async req => {
    const h = req.headers.authorization;
    let token: string | null = null, via: Auth['via'] = 'bearer';
    if (h) {
      const m = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(h);
      if (!m) throw new ApiError(401, 'invalid_token');
      token = m[1]!;
    } else {
      const c = cookieValue(req, COOKIE);
      if (c) { token = c; via = 'cookie'; }
    }
    if (!token) return;
    if (via === 'cookie' && !['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.headers[CSRF_HEADER] !== '1') {
      throw new ApiError(403, 'csrf');
    }
    const rows = await db.tx(null, q => q.query<{ user_id: string; session_id: string }>('select * from auth_session_resolve($1)', [sha256(token!)]));
    if (!rows[0]) { if (via === 'bearer') throw new ApiError(401, 'invalid_token'); return; }
    req.auth = { userId: rows[0].user_id, sessionId: rows[0].session_id, via };
  });

  const requireUser = (req: FastifyRequest): Auth => { if (!req.auth) throw new ApiError(401, 'unauthenticated'); return req.auth; };
  /** Runs fn as the signed-in user (RLS bound). */
  /** Runs fn as the signed-in user (RLS bound). A viewer's write to their household is answered 403 up front
   * (RLS would refuse it anyway, but as a misleading 404/422; M2 review #4). Non-members fall through to RLS. */
  const asUser = <T>(req: FastifyRequest, fn: (q: Q, a: Auth) => Promise<T>) => {
    const a = requireUser(req);
    const hid = (req.params as { hid?: string } | undefined)?.hid;
    return db.tx(a.userId, async q => {
      if (hid && req.method !== 'GET') {
        const [r] = await q.query<{ viewer: boolean }>('select is_member($1) and not can_write($1) as viewer', [hid]);
        if (r?.viewer) throw new ApiError(403, 'forbidden');
      }
      return fn(q, a);
    });
  };
  // Per client IP and, for sign-in starts, per address too: behind a proxy that is not trusted every request
  // shares one IP, and the address bucket still stops one inbox being flooded (M2 review #3).
  const rate = (req: FastifyRequest, email?: string) => {
    if (!allow(req.ip) || (email !== undefined && !allow(`email:${email}`))) throw new ApiError(429, 'rate_limited');
  };
  /** In-process first line, then the shared Postgres limit for the given checks. */
  const limit = async (req: FastifyRequest, checks: RateCheck[], email?: string) => { rate(req, email); await dbRate(checks); };

  app.get('/health', async () => ({ ok: true }));

  // ---------- consumer email OTP ----------
  app.post('/v1/auth/email/start', {
    schema: { body: { type: 'object', additionalProperties: false, required: ['email'], properties: { email: { type: 'string', maxLength: 254, pattern: EMAIL } } } },
  }, async req => {
    const email = (req.body as { email: string }).email.trim().toLowerCase();
    await limit(req, [['auth.start.ip', req.ip], ['auth.start.email', email]], email);
    // the database generates the code and queues it for the mailer worker; the API never sees it
    const id = await db.tx(null, async q => (await q.query<{ id: string }>('select auth_challenge_issue($1,$2,$3) id',
      ['consumer', email, config.otpTtlSeconds]))[0]!.id);
    return { challengeId: id, expiresIn: config.otpTtlSeconds };
  });

  app.post('/v1/auth/email/verify', {
    schema: { body: { type: 'object', additionalProperties: false, required: ['challengeId', 'email', 'code'], properties: {
      challengeId: { type: 'string', format: 'uuid' }, email: { type: 'string', maxLength: 254, pattern: EMAIL },
      code: { type: 'string', pattern: '^\\d{6}$' }, device: { type: 'string', maxLength: 120 }, client: { enum: ['web', 'app'] },
      // optional: document versions the user accepted on the sign-in screen (recorded as consent events)
      consent: { type: 'object', additionalProperties: false, properties: { terms: { type: 'string', pattern: '^[A-Za-z0-9._-]{1,40}$' }, privacy: { type: 'string', pattern: '^[A-Za-z0-9._-]{1,40}$' } } } } } },
  }, async (req, reply) => {
    const b = req.body as { challengeId: string; email: string; code: string; device?: string; client?: 'web' | 'app'; consent?: { terms?: string; privacy?: string } };
    const email = b.email.trim().toLowerCase(), token = newToken();
    await limit(req, [['auth.verify.ip', req.ip], ['auth.verify.email', email], ['auth.verify.chal', b.challengeId]]);
    const rows = await db.tx(null, q => q.query<{ user_id: string; session_id: string; created: boolean }>(
      'select * from auth_email_sign_in($1,$2,$3,$4,$5,$6)',
      [b.challengeId, email, b.code, sha256(token), config.sessionTtlSeconds, b.device ?? '']));
    if (!rows[0]) throw new ApiError(401, 'invalid_code');
    // The session already exists and the code is spent: a failed consent write must not strand the user without a
    // cookie. It is logged and the client can record it again through POST /v1/me/consents.
    if (b.consent) {
      await db.tx(rows[0].user_id, async q => {
        for (const kind of ['terms', 'privacy'] as const) if (b.consent![kind]) await q.query('select me_consent_record($1,$2,true,$3)', [kind, b.consent![kind], b.client === 'web' ? 'web' : 'app']);
      }).catch(e => req.log.warn({ err: e instanceof Error ? e.message : String(e) }, 'sign-in consent not recorded'));
    }
    if (b.client === 'web') {
      reply.header('set-cookie', `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${config.sessionTtlSeconds}${config.cookieSecure ? '; Secure' : ''}`);
      return { userId: rows[0].user_id, created: rows[0].created };
    }
    return { token, userId: rows[0].user_id, created: rows[0].created, expiresIn: config.sessionTtlSeconds };
  });

  app.post('/v1/auth/logout', async (req, reply) => {
    await asUser(req, (q, a) => q.query('select auth_session_revoke($1, null)', [a.sessionId]));
    reply.header('set-cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${config.cookieSecure ? '; Secure' : ''}`);
    return { ok: true };
  });

  // ---------- me, sessions ----------
  app.get('/v1/me', async req => asUser(req, async (q, a) => {
    const [user] = await q.query<{ id: string; locale: string; timezone: string }>('select id, locale, timezone, display_name as "displayName" from users');
    const households = await q.query(`select h.id, h.name, h.kind, m.role from households h join memberships m on m.household_id = h.id and m.user_id = $1 order by h.created_at`, [a.userId]);
    return { user, households };
  }));

  app.get('/v1/sessions', async req => asUser(req, async (q, a) => {
    const rows = await q.query<{ id: string }>('select * from auth_sessions_mine()');
    return { sessions: rows.map(r => ({ ...r, current: r.id === a.sessionId })) };
  }));
  app.delete('/v1/sessions/:id', { schema: { params: { type: 'object', properties: { id: { type: 'string', format: 'uuid' } } } } }, async req => asUser(req, async q => {
    const [r] = await q.query<{ n: number }>('select auth_session_revoke($1, null) n', [(req.params as { id: string }).id]);
    if (!r || r.n === 0) throw new ApiError(404, 'not_found');
    return { revoked: r.n };
  }));
  app.post('/v1/sessions/revoke-others', async req => asUser(req, async (q, a) => {
    const [r] = await q.query<{ n: number }>('select auth_session_revoke(null, $1) n', [a.sessionId]);
    return { revoked: r!.n };
  }));

  ledgerRoutes(app, { db, asUser, requireUser });
  moneyRoutes(app, { asUser, categorizer });
  billingRoutes(app, { db, asUser, verifier: storeVerifier, limit: (req, key, a) => key === 'user' ? dbRate([['billing.user', a!.userId]]) : dbRate([['billing.ip', req.ip]]) });
  fxRoutes(app, { asUser });
  planningRoutes(app, { asUser, now });
  householdRoutes(app, { asUser, dbRate, requireUser });
  assetRoutes(app, { asUser });
  splitRoutes(app, { asUser });
  calcRoutes(app, { rate: async req => { if (!allowCalc(req.ip)) throw new ApiError(429, 'rate_limited'); await dbRate([['calc.ip', req.ip]]); } });
  siteRoutes(app, { db, email: EMAIL, jobs, applyRate: () => dbRate([['site.apply.all', 'all']]), rate: async (req, email) => { if (!allowSite(req.ip) || !allowSite(`email:${email}`)) throw new ApiError(429, 'rate_limited'); await dbRate([['site.ip', req.ip], ['site.email', email]]); } });
  emailRoutes(app, { db, secret: config.unsubscribeSecret ?? null, rate: async req => { if (!allowSite(req.ip)) throw new ApiError(429, 'rate_limited'); await dbRate([['site.ip', req.ip]]); } });
  accountRoutes(app, { asUser, requireUser, now, dbRate, clearCookie: () => `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${config.cookieSecure ? '; Secure' : ''}` });
  adminRoutes(app, { db, config, rate, dbRate });
  adminToolsRoutes(app, { db, asUser });
  applicationRoutes(app, { db });
  return app;
}

export type AsUser = <T>(req: FastifyRequest, fn: (q: Q, a: Auth) => Promise<T>) => Promise<T>;
export type { FastifyReply };
