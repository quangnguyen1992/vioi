// Maps errors to HTTP without leaking SQL, stack traces or other tenants' identifiers.
import { FinanceError } from '@vioi/finance-core';

export class ApiError extends Error {
  readonly status: number; readonly code: string; readonly detail?: string; readonly retryAfter?: number;
  constructor(status: number, code: string, detail?: string, retryAfter?: number) { super(code); this.status = status; this.code = code; this.detail = detail; this.retryAfter = retryAfter; }
}

const PG: Record<string, [number, string]> = {
  P0429: [429, 'rate_limited'],
  P0401: [403, 'reauth_required'],      // account deletion needs a session created in the last 30 minutes
  P0409: [409, 'transfer_required'],    // sole owner of a household that still has other members
  P0400: [400, 'email_mismatch'],       // confirmation email does not match the account
  '42501': [403, 'forbidden'],          // RLS / privilege / guard
  '23514': [422, 'invariant_violation'],// ledger invariants, check constraints
  '23505': [409, 'conflict'],           // unique (idempotency key, reversal slot)
  '23503': [422, 'invalid_reference'],  // FK: unknown or cross-tenant account
  '54000': [422, 'limit_reached'],      // too many households / open invites
  '55000': [409, 'archived'],           // split group is archived (frozen)
  '22023': [400, 'invalid_parameter'],
  '22P02': [400, 'invalid_parameter'],
  '23502': [400, 'invalid_parameter'],
};

export function toHttp(err: unknown): { status: number; body: Record<string, unknown>; headers?: Record<string, string> } {
  if (err instanceof ApiError) return { status: err.status, body: { error: err.code, ...(err.detail ? { detail: err.detail } : {}) }, ...(err.retryAfter ? { headers: { 'retry-after': String(err.retryAfter) } } : {}) };
  if (err instanceof FinanceError) return { status: 422, body: { error: 'invalid_amount', detail: err.message } };
  const e = err as { code?: string; statusCode?: number; validation?: unknown; message?: string };
  if (e?.validation) return { status: 400, body: { error: 'invalid_request' } };
  if (e?.code && PG[e.code]) {
    const [status, code] = PG[e.code]!;
    // RLS insert denials surface as 42501 "new row violates row-level security policy"
    return { status, body: { error: code } };
  }
  if (e?.statusCode && e.statusCode >= 400 && e.statusCode < 500) return { status: e.statusCode, body: { error: 'invalid_request' } };
  return { status: 500, body: { error: 'internal' } };
}
