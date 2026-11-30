// The one way the API writes money movements. Lines go in a single INSERT (the database validates each
// statement: balanced, one currency, private-account rules, reversal mirror). Replays by idempotency key
// return the original entry. Visibility is derived from the accounts, never taken from the client.
import { createHash } from 'node:crypto';
import type { Q } from '../db.ts';
import { ApiError } from '../errors.ts';

export interface Line { accountId: string; debit?: number; credit?: number }
/** Client idempotency keys. `rec:`, `csv:` and `fx:` are reserved for keys the server derives (recurring runner, CSV
 * import); letting a client post under them would let a co-member squat a future occurrence (M2 review #1). */
export const CLIENT_KEY = { type: 'string', minLength: 8, maxLength: 128, pattern: '^(?!rec:|csv:|fx:)' } as const;

export interface PostInput { occurredOn: string; memo?: string | null; idempotencyKey: string; lines: Line[]; reverses?: string }
export interface Account { id: string; type: string; currency: string; visibility: string; name: string }

export async function visibleAccounts(q: Q, hid: string, ids: string[]) {
  const unique = [...new Set(ids)];
  const rows = await q.query<Account>(`select id, type, currency, visibility, name from accounts where household_id = $1 and id = any($2::uuid[])`, [hid, unique]);
  if (rows.length !== unique.length) throw new ApiError(422, 'invalid_reference');
  return new Map(rows.map(r => [r.id, r]));
}

/** Canonical digest of what the client asked for; line order does not matter. */
export function requestDigest(p: PostInput) {
  const lines = p.lines.map(l => `${l.accountId}:${l.debit ?? 0}:${l.credit ?? 0}`).sort();
  return createHash('sha256').update(JSON.stringify([p.occurredOn, p.memo ?? null, p.reverses ?? null, lines])).digest();
}

export async function postEntry(q: Q, userId: string, hid: string, p: PostInput): Promise<{ id: string; replayed: boolean }> {
  const digest = requestDigest(p);
  const [prior] = await q.query<{ id: string; request_digest: Buffer | Uint8Array | null }>(
    `select id, request_digest from journal_entries where household_id = $1 and idempotency_key = $2`, [hid, p.idempotencyKey]);
  if (prior) {
    if (!prior.request_digest || !Buffer.from(prior.request_digest).equals(digest)) throw new ApiError(409, 'idempotency_mismatch');
    return { id: prior.id, replayed: true };
  }
  const accts = await visibleAccounts(q, hid, p.lines.map(l => l.accountId));
  const currencies = new Set([...accts.values()].map(x => x.currency));
  if (currencies.size !== 1) throw new ApiError(422, 'invariant_violation', 'mixed currencies');
  const currency = [...currencies][0]!;
  const visibility = [...accts.values()].some(x => x.visibility === 'private') ? 'private' : 'shared';
  let id: string;
  try {
    const rows = await q.query<{ id: string }>(
      `insert into journal_entries(household_id, created_by, visibility, occurred_on, memo, idempotency_key, currency, reverses_entry_id, request_digest) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
      [hid, userId, visibility, p.occurredOn, p.memo ?? null, p.idempotencyKey, currency, p.reverses ?? null, digest]);
    id = rows[0]!.id;
  } catch (e) {
    // the key exists but is not visible (another member's private entry), or the target is already reversed
    if ((e as { code?: string }).code === '23505') throw new ApiError(409, 'conflict');
    throw e;
  }
  const params: unknown[] = [id, hid, currency];
  const values = p.lines.map(l => { params.push(l.accountId, l.debit ?? 0, l.credit ?? 0); const i = params.length; return `($1,$2,$${i - 2},$3,$${i - 1},$${i})`; });
  await q.query(`insert into journal_lines(entry_id, household_id, account_id, currency, debit, credit) values ${values.join(',')}`, params);
  return { id, replayed: false };
}

/** Simple transaction kinds mapped to double entry. money = asset/liability; category = income/expense. */
export function linesFor(kind: string, amount: number, a: { money: Account; other: Account }): Line[] {
  const money = ['asset', 'liability'];
  const need = (ok: boolean, why: string) => { if (!ok) throw new ApiError(422, 'invalid_account', why); };
  need(money.includes(a.money.type), 'accountId must be an asset or liability account');
  switch (kind) {
    case 'expense': need(a.other.type === 'expense', 'category must be an expense account'); return [{ accountId: a.other.id, debit: amount }, { accountId: a.money.id, credit: amount }];
    case 'refund': need(a.other.type === 'expense', 'category must be an expense account'); return [{ accountId: a.money.id, debit: amount }, { accountId: a.other.id, credit: amount }];
    case 'income': need(a.other.type === 'income', 'category must be an income account'); return [{ accountId: a.money.id, debit: amount }, { accountId: a.other.id, credit: amount }];
    case 'transfer': need(money.includes(a.other.type) && a.other.id !== a.money.id, 'transfer needs two different money accounts'); return [{ accountId: a.other.id, debit: amount }, { accountId: a.money.id, credit: amount }];
    default: throw new ApiError(400, 'invalid_request');
  }
}

/** bigint-safe conversion of SQL numeric/bigint text to a JS safe integer. */
export function safeInt(v: unknown): number {
  const s = String(v ?? '0');
  if (!/^-?\d+$/.test(s)) throw new ApiError(500, 'internal');
  const b = BigInt(s);
  if (b > BigInt(Number.MAX_SAFE_INTEGER) || b < -BigInt(Number.MAX_SAFE_INTEGER)) throw new ApiError(422, 'invariant_violation', 'amount exceeds safe range');
  return Number(b);
}
