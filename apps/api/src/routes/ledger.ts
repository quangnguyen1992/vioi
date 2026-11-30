// Ledger slice (M1 proof of tenant isolation; M2 extends it). Authorization is RLS: every query runs as the
// signed-in user. The API never trusts client-supplied household membership or visibility.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Database } from '../db.ts';
import type { AsUser, Auth } from '../app.ts';
import { ApiError } from '../errors.ts';

const UUID = { type: 'string', format: 'uuid' } as const;
const MONEY = { type: 'integer', minimum: 0, maximum: Number.MAX_SAFE_INTEGER } as const;
const HID = { type: 'object', required: ['hid'], properties: { hid: UUID } } as const;

export function ledgerRoutes(app: FastifyInstance, d: { db: Database; asUser: AsUser; requireUser: (r: FastifyRequest) => Auth }) {
  const { asUser } = d;

  app.get('/v1/households/:hid/accounts', { schema: { params: HID } }, async req => asUser(req, async q => {
    const { hid } = req.params as { hid: string };
    const rows = await q.query(`select id, name, type, currency, visibility, (owner_user_id is not null) as private from accounts where household_id = $1 order by created_at, id`, [hid]);
    return { accounts: rows };
  }));

  app.post('/v1/households/:hid/accounts', {
    schema: { params: HID, body: { type: 'object', additionalProperties: false, required: ['name', 'type'], properties: {
      name: { type: 'string', minLength: 1, maxLength: 80 }, type: { enum: ['asset', 'liability', 'income', 'expense', 'equity'] },
      currency: { type: 'string', pattern: '^[A-Z]{3}$' }, private: { type: 'boolean' } } } },
  }, async (req, reply) => asUser(req, async (q, a) => {
    const { hid } = req.params as { hid: string };
    const b = req.body as { name: string; type: string; currency?: string; private?: boolean };
    const [row] = await q.query<{ id: string }>(
      `insert into accounts(household_id, owner_user_id, visibility, name, type, currency) values ($1,$2,$3,$4,$5,$6) returning id`,
      [hid, b.private ? a.userId : null, b.private ? 'private' : 'shared', b.name.trim(), b.type, b.currency ?? 'VND']);
    reply.code(201);
    return { id: row!.id };
  }));

  app.post('/v1/households/:hid/entries', {
    schema: { params: HID, body: { type: 'object', additionalProperties: false, required: ['occurredOn', 'idempotencyKey', 'lines'], properties: {
      occurredOn: { type: 'string', format: 'date' }, memo: { type: 'string', maxLength: 500 },
      idempotencyKey: { type: 'string', minLength: 8, maxLength: 128 },
      lines: { type: 'array', minItems: 2, maxItems: 200, items: { type: 'object', additionalProperties: false, required: ['accountId'], properties: {
        accountId: UUID, debit: MONEY, credit: MONEY } } } } } },
  }, async (req, reply) => asUser(req, async (q, a) => {
    const { hid } = req.params as { hid: string };
    const b = req.body as { occurredOn: string; memo?: string; idempotencyKey: string; lines: { accountId: string; debit?: number; credit?: number }[] };
    // replay: the same key returns the original entry (only if the caller created it)
    const [prior] = await q.query<{ id: string }>(`select id from journal_entries where household_id = $1 and idempotency_key = $2`, [hid, b.idempotencyKey]);
    if (prior) return { id: prior.id, replayed: true };
    const ids = [...new Set(b.lines.map(l => l.accountId))];
    const accts = await q.query<{ id: string; currency: string; private: boolean }>(
      `select id, currency, (visibility = 'private') as private from accounts where household_id = $1 and id = any($2::uuid[])`, [hid, ids]);
    if (accts.length !== ids.length) throw new ApiError(422, 'invalid_reference');
    const currencies = new Set(accts.map(x => x.currency));
    if (currencies.size !== 1) throw new ApiError(422, 'invariant_violation', 'mixed currencies');
    const currency = accts[0]!.currency, visibility = accts.some(x => x.private) ? 'private' : 'shared';
    const [e] = await q.query<{ id: string }>(
      `insert into journal_entries(household_id, created_by, visibility, occurred_on, memo, idempotency_key, currency) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [hid, a.userId, visibility, b.occurredOn, b.memo ?? null, b.idempotencyKey, currency]);
    // contract: all lines of an entry in one INSERT (statement-level validation)
    const params: unknown[] = [e!.id, hid, currency];
    const values = b.lines.map(l => { params.push(l.accountId, l.debit ?? 0, l.credit ?? 0); const i = params.length; return `($1,$2,$${i - 2},$3,$${i - 1},$${i})`; });
    await q.query(`insert into journal_lines(entry_id, household_id, account_id, currency, debit, credit) values ${values.join(',')}`, params);
    reply.code(201);
    return { id: e!.id, replayed: false };
  }));

  app.get('/v1/households/:hid/entries', {
    schema: { params: HID, querystring: { type: 'object', additionalProperties: false, properties: { limit: { type: 'integer', minimum: 1, maximum: 200 } } } },
  }, async req => asUser(req, async q => {
    const { hid } = req.params as { hid: string };
    const limit = (req.query as { limit?: number }).limit ?? 50;
    const entries = await q.query<{ id: string }>(`select id, occurred_on, memo, visibility, currency, reverses_entry_id, created_at from journal_entries where household_id = $1 order by occurred_on desc, created_at desc limit $2`, [hid, limit]);
    const lines = entries.length ? await q.query<{ entry_id: string }>(`select entry_id, account_id, debit, credit from journal_lines where entry_id = any($1::uuid[]) order by id`, [entries.map(x => x.id)]) : [];
    return { entries: entries.map(x => ({ ...x, lines: lines.filter(l => l.entry_id === x.id).map(({ entry_id: _e, ...l }) => ({ ...l, debit: Number((l as any).debit), credit: Number((l as any).credit) })) })) };
  }));

  app.get('/v1/households/:hid/balances', { schema: { params: HID } }, async req => asUser(req, async q => {
    const { hid } = req.params as { hid: string };
    const rows = await q.query<{ account_id: string; debit: string; credit: string }>(
      `select a.id account_id, coalesce(sum(l.debit),0)::text debit, coalesce(sum(l.credit),0)::text credit from accounts a left join journal_lines l on l.account_id = a.id where a.household_id = $1 group by a.id order by a.id`, [hid]);
    return { balances: rows.map(r => ({ accountId: r.account_id, debit: r.debit, credit: r.credit })) };
  }));
}
