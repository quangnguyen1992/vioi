// Vioi Plus through the App Store (StoreKit 2). The iPhone app buys with appAccountToken = the Vioi user id and
// sends the signed transaction here; App Store Server Notifications (V2) keep renewals, expiries and refunds
// current. Every signed payload is verified (Apple Root CA - G3 chain, bundle id, app id, environment) by the
// StoreVerifier before anything is stored; the database links one Apple subscription to one Vioi account.
//   GET  /v1/me/plan                          plan, expiry and this month's AI allowance
//   POST /v1/billing/apple/transactions       { signedTransaction }  (signed-in buyer)
//   POST /v1/billing/apple/notifications      { signedPayload }      (Apple's servers; no session)
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { AsUser, Auth } from '../app.ts';
import type { Database } from '../db.ts';
import { ApiError } from '../errors.ts';
import { AI_FREE_MONTHLY, AI_PLUS_MONTHLY } from '../ai.ts';

export const PLUS_PRODUCTS = ['app.vioi.ios.plus.monthly', 'app.vioi.ios.plus.yearly'] as const;

export interface StoreTransaction {
  originalTransactionId: string; productId: string; environment: 'Production' | 'Sandbox';
  expiresAt: number; revokedAt: number | null; signedAt: number; appAccountToken: string | null; type: string;
}
export interface StoreVerifier {
  /** Verifies a StoreKit 2 signed transaction; throws when the signature, chain, bundle or environment is wrong. */
  transaction(jws: string): Promise<StoreTransaction>;
  /** Verifies an App Store Server Notification V2; null when it carries no transaction (e.g. TEST). */
  notification(jws: string): Promise<StoreTransaction | null>;
}
export class StoreVerificationError extends Error {}

const JWS = { type: 'string', minLength: 20, maxLength: 20_000, pattern: '^[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+$' } as const;
const iso = (d: Date | string | null) => d === null ? null : new Date(d).toISOString();

export function billingRoutes(app: FastifyInstance, { db, asUser, verifier, limit }: {
  db: Database; asUser: AsUser; verifier: StoreVerifier | undefined;
  limit: (req: FastifyRequest, key: 'user' | 'ip', a?: Auth) => Promise<void>;
}) {
  const plan = async (q: { query: <T>(sql: string, p?: unknown[]) => Promise<T[]> }) => {
    const [p] = await q.query<{ plan: string; expires_at: Date | null; product_id: string | null; environment: string | null }>('select * from me_plan()');
    const [u] = await q.query<{ used: number }>('select ai_assist_used() used');
    const plus = p?.plan === 'plus';
    return { plan: plus ? 'plus' : 'free', expiresAt: iso(p?.expires_at ?? null), productId: p?.product_id ?? null,
      sandbox: p?.environment === 'Sandbox', ai: { used: Number(u?.used ?? 0), limit: plus ? AI_PLUS_MONTHLY : AI_FREE_MONTHLY } };
  };

  app.get('/v1/me/plan', async req => asUser(req, async q => plan(q)));

  app.post('/v1/billing/apple/transactions', {
    schema: { body: { type: 'object', additionalProperties: false, required: ['signedTransaction'], properties: { signedTransaction: JWS } } },
  }, async req => {
    const a = (req as FastifyRequest & { auth: Auth | null }).auth;
    if (!a) throw new ApiError(401, 'unauthenticated');
    await limit(req, 'user', a);
    if (!verifier) throw new ApiError(503, 'billing_unavailable');
    let t: StoreTransaction;
    try { t = await verifier.transaction((req.body as { signedTransaction: string }).signedTransaction); }
    catch { throw new ApiError(400, 'invalid_transaction'); }
    if (!(PLUS_PRODUCTS as readonly string[]).includes(t.productId) || t.type !== 'Auto-Renewable Subscription') throw new ApiError(422, 'unknown_product');
    // bound at purchase time: a transaction bought for another Vioi account (or with no account) is refused
    if (!t.appAccountToken || t.appAccountToken.toLowerCase() !== a.userId.toLowerCase()) throw new ApiError(403, 'wrong_account');
    return asUser(req, async q => {
      const [r] = await q.query<{ res: string }>('select billing_apple_record($1,$2,$3,$4,$5,$6) res', [
        t.originalTransactionId, t.productId, t.environment, new Date(t.expiresAt), t.revokedAt === null ? null : new Date(t.revokedAt), new Date(t.signedAt)]);
      if (r?.res === 'other_account') throw new ApiError(409, 'linked_to_other_account');
      return plan(q);
    });
  });

  app.post('/v1/billing/apple/notifications', {
    schema: { body: { type: 'object', additionalProperties: true, required: ['signedPayload'], properties: { signedPayload: JWS } } },
  }, async (req, reply) => {
    await limit(req, 'ip');
    if (!verifier) throw new ApiError(503, 'billing_unavailable');
    let t: StoreTransaction | null;
    try { t = await verifier.notification((req.body as { signedPayload: string }).signedPayload); }
    catch { throw new ApiError(400, 'invalid_notification'); }
    if (t && (PLUS_PRODUCTS as readonly string[]).includes(t.productId)) {
      await db.tx(null, q => q.query('select billing_apple_notify($1,$2,$3,$4,$5,$6)', [
        t.originalTransactionId, t.productId, t.environment, new Date(t.expiresAt), t.revokedAt === null ? null : new Date(t.revokedAt), new Date(t.signedAt)]));
    }
    return reply.code(200).send({ ok: true });
  });
}
