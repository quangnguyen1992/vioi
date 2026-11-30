// Ledger slice (M1 proof of tenant isolation; M2 extends it). Authorization is RLS: every query runs as the
// signed-in user. The API never trusts client-supplied household membership or visibility.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Database } from '../db.ts';
import type { AsUser, Auth } from '../app.ts';
import { CLIENT_KEY, postEntry } from '../ledger/post.ts';
import { ApiError } from '../errors.ts';
import { EXP } from '../ledger/fx.ts';
import { fxFor } from './fx.ts';

const UUID = { type: 'string', format: 'uuid' } as const;
const MONEY = { type: 'integer', minimum: 0, maximum: Number.MAX_SAFE_INTEGER } as const;
const HID = { type: 'object', required: ['hid'], properties: { hid: UUID } } as const;

export function ledgerRoutes(app: FastifyInstance, d: { db: Database; asUser: AsUser; requireUser: (r: FastifyRequest) => Auth }) {
  const { asUser } = d;

  app.get('/v1/households/:hid/accounts', { schema: { params: HID } }, async req => asUser(req, async q => {
    const { hid } = req.params as { hid: string };
    const rows = await q.query(`select id, name, type, currency, visibility, (owner_user_id is not null) as private, system_key from accounts where household_id = $1 order by created_at, id`, [hid]);
    return { accounts: rows };
  }));

  app.post('/v1/households/:hid/accounts', {
    schema: { params: HID, body: { type: 'object', additionalProperties: false, required: ['name', 'type'], properties: {
      name: { type: 'string', minLength: 1, maxLength: 80 }, type: { enum: ['asset', 'liability', 'income', 'expense', 'equity'] },
      currency: { type: 'string', pattern: '^[A-Z]{3}$' }, private: { type: 'boolean' } } } },
  }, async (req, reply) => asUser(req, async (q, a) => {
    const { hid } = req.params as { hid: string };
    const b = req.body as { name: string; type: string; currency?: string; private?: boolean };
    const currency = b.currency ?? 'VND';
    if (EXP[currency] === undefined) throw new ApiError(422, 'unsupported_currency');
    if (currency !== 'VND' && b.type !== 'asset' && b.type !== 'liability') throw new ApiError(422, 'invalid_account', 'only wallets and cards can hold another currency');
    const [row] = await q.query<{ id: string }>(
      `insert into accounts(household_id, owner_user_id, visibility, name, type, currency) values ($1,$2,$3,$4,$5,$6) returning id`,
      [hid, b.private ? a.userId : null, b.private ? 'private' : 'shared', b.name.trim(), b.type, currency]);
    reply.code(201);
    return { id: row!.id };
  }));

  app.post('/v1/households/:hid/entries', {
    schema: { params: HID, body: { type: 'object', additionalProperties: false, required: ['occurredOn', 'idempotencyKey', 'lines'], properties: {
      occurredOn: { type: 'string', format: 'date' }, memo: { type: 'string', maxLength: 500 },
      idempotencyKey: CLIENT_KEY,
      lines: { type: 'array', minItems: 2, maxItems: 200, items: { type: 'object', additionalProperties: false, required: ['accountId'], properties: {
        accountId: UUID, debit: MONEY, credit: MONEY } } } } } },
  }, async (req, reply) => asUser(req, async (q, a) => {
    const { hid } = req.params as { hid: string };
    const b = req.body as { occurredOn: string; memo?: string; idempotencyKey: string; lines: { accountId: string; debit?: number; credit?: number }[] };
    const r = await postEntry(q, a.userId, hid, { occurredOn: b.occurredOn, memo: b.memo, idempotencyKey: b.idempotencyKey, lines: b.lines });
    reply.code(r.replayed ? 200 : 201);
    return r;
  }));

  app.get('/v1/households/:hid/entries', {
    schema: { params: HID, querystring: { type: 'object', additionalProperties: false, properties: { limit: { type: 'integer', minimum: 1, maximum: 200 } } } },
  }, async req => asUser(req, async q => {
    const { hid } = req.params as { hid: string };
    const limit = (req.query as { limit?: number }).limit ?? 50;
    const entries = await q.query<{ id: string }>(`select id, occurred_on, memo, visibility, currency, reverses_entry_id, created_at from journal_entries where household_id = $1 order by occurred_on desc, created_at desc limit $2`, [hid, limit]);
    const lines = entries.length ? await q.query<{ entry_id: string }>(`select entry_id, account_id, debit, credit from journal_lines where entry_id = any($1::uuid[]) order by id`, [entries.map(x => x.id)]) : [];
    const fx = await fxFor(q, entries as { id: string; reverses_entry_id: string | null }[]);
    return { entries: entries.map(x => ({ ...x, fx: fx.get(x.id) ?? null, lines: lines.filter(l => l.entry_id === x.id).map(({ entry_id: _e, ...l }) => ({ ...l, debit: Number((l as any).debit), credit: Number((l as any).credit) })) })) };
  }));

  app.get('/v1/households/:hid/balances', { schema: { params: HID } }, async req => asUser(req, async q => {
    const { hid } = req.params as { hid: string };
    const rows = await q.query<{ account_id: string; debit: string; credit: string }>(
      `select a.id account_id, coalesce(sum(l.debit),0)::text debit, coalesce(sum(l.credit),0)::text credit from accounts a left join journal_lines l on l.account_id = a.id where a.household_id = $1 group by a.id order by a.id`, [hid]);
    return { balances: rows.map(r => ({ accountId: r.account_id, debit: r.debit, credit: r.credit })) };
  }));
}
