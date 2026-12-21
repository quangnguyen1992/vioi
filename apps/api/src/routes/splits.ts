// M3 Chia tiền: split groups inside a household, participants (with or without a Vioi account), expenses with
// equal or custom shares, settlements, balances and a minimal settle-up plan with VietQR payloads.
// The database enforces that shares add up to the amount (deferred constraint trigger, checked at commit) and
// that only the user themself can link a participant to their account or set that participant's bank details.
// Balances and plans are finance-core integer math over rows the caller can read.
import type { FastifyInstance } from 'fastify';
import { FinanceError, groupBalances, settleUp, splitEqual, vietQr } from '@vioi/finance-core';
import type { AsUser } from '../app.ts';
import type { Q } from '../db.ts';
import { ApiError } from '../errors.ts';
import { safeInt } from '../ledger/post.ts';

const UUID = { type: 'string', format: 'uuid' } as const;
const DATE = { type: 'string', format: 'date' } as const;
const HID = { type: 'object', required: ['hid'], properties: { hid: UUID } } as const;
const GID = { type: 'object', required: ['hid', 'gid'], properties: { hid: UUID, gid: UUID } } as const;
const GID_ID = { type: 'object', required: ['hid', 'gid', 'id'], properties: { hid: UUID, gid: UUID, id: UUID } } as const;
// 10^12 đồng (1.000 tỷ) per expense or settlement keeps every balance far inside safe integers (M3 review #3)
const SPLIT_CAP = 1_000_000_000_000;
const POSITIVE = { type: 'integer', minimum: 1, maximum: SPLIT_CAP } as const;
const QR = { anyOf: [{ type: 'null' }, { type: 'object', additionalProperties: false, required: ['bin', 'account'], properties: {
  bin: { type: 'string', pattern: '^\\d{6}$' }, account: { type: 'string', pattern: '^[0-9A-Za-z]{1,19}$' }, name: { type: 'string', maxLength: 50 } } }] };

async function guarded<T>(fn: () => Promise<T>): Promise<T> {
  try { return await fn(); } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === '42501' || code === '23503') throw new ApiError(422, 'invalid_reference');
    if (code === '23505') throw new ApiError(409, 'conflict');
    throw e;
  }
}
const iso = (d: Date | string) => (d instanceof Date ? d.toISOString() : String(d)).slice(0, 10);

type Part = { id: string; display_name: string; user_id: string | null; qr_bin: string | null; qr_account: string | null; qr_name: string | null };

async function loadGroup(q: Q, hid: string, gid: string, me: string) {
  const [g] = await q.query<{ id: string; name: string; archived_at: string | null }>(
    'select id, name, archived_at from split_groups where household_id = $1 and id = $2', [hid, gid]);
  if (!g) throw new ApiError(404, 'not_found');
  const parts = await q.query<Part>('select id, display_name, user_id, qr_bin, qr_account, qr_name from split_participants where group_id = $1 order by created_at, id', [gid]);
  const exps = await q.query<{ id: string; payer_id: string; a: string; description: string; occurred_on: Date }>(
    'select id, payer_id, amount_minor::text a, description, occurred_on from split_expenses where group_id = $1 order by occurred_on, created_at, id', [gid]);
  const shares = await q.query<{ expense_id: string; participant_id: string; s: string }>(
    'select expense_id, participant_id, share_minor::text s from split_shares where group_id = $1', [gid]);
  const sets = await q.query<{ id: string; from_id: string; to_id: string; a: string; settled_on: Date; note: string | null }>(
    'select id, from_id, to_id, amount_minor::text a, settled_on, note from split_settlements where group_id = $1 order by settled_on, created_at, id', [gid]);

  const byExpense = new Map<string, Record<string, number>>();
  for (const s of shares) { const m = byExpense.get(s.expense_id) ?? {}; m[s.participant_id] = safeInt(s.s); byExpense.set(s.expense_id, m); }
  const expenses = exps.map(e => ({ id: e.id, payerId: e.payer_id, amount: safeInt(e.a), description: e.description, occurredOn: iso(e.occurred_on), shares: byExpense.get(e.id) ?? {} }));
  const settlements = sets.map(s => ({ id: s.id, fromId: s.from_id, toId: s.to_id, amount: safeInt(s.a), settledOn: iso(s.settled_on), note: s.note }));
  const ids = parts.map(p => p.id);
  // history stays readable even if balances cannot be computed exactly (then no plan is offered)
  let balances: Record<string, number> | null = null;
  try { balances = groupBalances(ids, expenses.map(e => ({ payer: e.payerId, shares: e.shares })), settlements.map(s => ({ from: s.fromId, to: s.toId, amount: s.amount }))); }
  catch (e) { if (!(e instanceof FinanceError)) throw e; }
  const byId = new Map(parts.map(p => [p.id, p]));
  // A QR is offered only for the receiver's own saved details; it is a convenience to open a banking app,
  // never proof of payment (a settlement is recorded only when someone records it).
  const plan = (balances ? settleUp(balances) : []).map(t => {
    const to = byId.get(t.to)!;
    let qr: string | null = null;
    if (to.qr_bin && to.qr_account) {
      try { qr = vietQr({ bin: to.qr_bin, account: to.qr_account, amount: t.amount, memo: `Vioi ${g.name}` }); } catch (e) { if (!(e instanceof FinanceError)) throw e; }
    }
    return { ...t, qr };
  });
  return {
    group: { id: g.id, name: g.name, archived: g.archived_at != null },
    participants: parts.map(p => ({ id: p.id, displayName: p.display_name, me: p.user_id === me, linked: p.user_id != null,
      qr: p.qr_bin ? { bin: p.qr_bin, account: p.qr_account, name: p.qr_name } : null })),
    expenses, settlements, balances, plan,
  };
}

export function splitRoutes(app: FastifyInstance, { asUser }: { asUser: AsUser }) {
  app.get('/v1/households/:hid/splits', { schema: { params: HID } }, async req => asUser(req, async q => {
    const rows = await q.query<{ id: string; name: string; archived_at: string | null; created_at: string }>(
      'select id, name, archived_at, created_at from split_groups where household_id = $1 order by created_at, id', [(req.params as { hid: string }).hid]);
    return { groups: rows.map(r => ({ id: r.id, name: r.name, archived: r.archived_at != null, createdAt: r.created_at })) };
  }));

  app.post('/v1/households/:hid/splits', {
    schema: { params: HID, body: { type: 'object', additionalProperties: false, required: ['name'], properties: {
      name: { type: 'string', minLength: 1, maxLength: 80, pattern: '\\S' }, includeMe: { type: 'boolean' }, myName: { type: 'string', minLength: 1, maxLength: 60, pattern: '\\S' } } } },
  }, async (req, reply) => asUser(req, async (q, a) => {
    const { hid } = req.params as { hid: string };
    const b = req.body as { name: string; includeMe?: boolean; myName?: string };
    const [g] = await q.query<{ id: string }>('insert into split_groups(household_id, name, created_by) values ($1, $2, $3) returning id', [hid, b.name.trim(), a.userId]);
    if (b.includeMe !== false) {
      await q.query('insert into split_participants(group_id, household_id, display_name, user_id, created_by) values ($1, $2, $3, $4, $4)',
        [g!.id, hid, (b.myName ?? 'Tôi').trim(), a.userId]);
    }
    reply.code(201);
    return { id: g!.id };
  }));

  app.get('/v1/households/:hid/splits/:gid', { schema: { params: GID } }, async req => asUser(req, async (q, a) => {
    const { hid, gid } = req.params as { hid: string; gid: string };
    return loadGroup(q, hid, gid, a.userId);
  }));

  app.patch('/v1/households/:hid/splits/:gid', {
    schema: { params: GID, body: { type: 'object', additionalProperties: false, minProperties: 1, properties: {
      name: { type: 'string', minLength: 1, maxLength: 80, pattern: '\\S' }, archived: { type: 'boolean' } } } },
  }, async req => asUser(req, async q => {
    const { hid, gid } = req.params as { hid: string; gid: string };
    const b = req.body as { name?: string; archived?: boolean };
    const rows = await q.query(`update split_groups set name = coalesce($3, name),
      archived_at = case when $4::boolean is null then archived_at when $4 then coalesce(archived_at, now()) else null end
      where household_id = $1 and id = $2 returning id`, [hid, gid, b.name?.trim() ?? null, b.archived ?? null]);
    if (!rows.length) throw new ApiError(404, 'not_found');
    return { ok: true };
  }));

  app.delete('/v1/households/:hid/splits/:gid', { schema: { params: GID } }, async req => asUser(req, async q => {
    const { hid, gid } = req.params as { hid: string; gid: string };
    if (!(await q.query('delete from split_groups where household_id = $1 and id = $2 returning id', [hid, gid])).length) throw new ApiError(404, 'not_found');
    return { ok: true };
  }));

  // ---------- participants ----------
  app.post('/v1/households/:hid/splits/:gid/participants', {
    schema: { params: GID, body: { type: 'object', additionalProperties: false, required: ['displayName'], properties: {
      displayName: { type: 'string', minLength: 1, maxLength: 60, pattern: '\\S' }, me: { type: 'boolean' }, qr: QR } } },
  }, async (req, reply) => asUser(req, async (q, a) => {
    const { hid, gid } = req.params as { hid: string; gid: string };
    const b = req.body as { displayName: string; me?: boolean; qr?: { bin: string; account: string; name?: string } | null };
    const [r] = await guarded(() => q.query<{ id: string }>(
      `insert into split_participants(group_id, household_id, display_name, user_id, qr_bin, qr_account, qr_name, created_by)
       values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
      [gid, hid, b.displayName.trim(), b.me ? a.userId : null, b.qr?.bin ?? null, b.qr?.account ?? null, b.qr?.name?.trim() || null, a.userId]));
    reply.code(201);
    return { id: r!.id };
  }));

  // RLS: rows linked to another user, and unlinked rows someone else created, are invisible to UPDATE here (404).
  app.patch('/v1/households/:hid/splits/:gid/participants/:id', {
    schema: { params: GID_ID, body: { type: 'object', additionalProperties: false, minProperties: 1, properties: {
      displayName: { type: 'string', minLength: 1, maxLength: 60, pattern: '\\S' }, qr: QR } } },
  }, async req => asUser(req, async q => {
    const { hid, gid, id } = req.params as { hid: string; gid: string; id: string };
    const b = req.body as { displayName?: string; qr?: { bin: string; account: string; name?: string } | null };
    const hasQr = 'qr' in b;
    // the link to a user is fixed at creation (DB trigger); RLS lets only the linked user, or the creator of an
    // unlinked participant, change the row, so nobody can redirect another person's payouts (M3 review #1)
    const rows = await guarded(() => q.query(`update split_participants set
        display_name = coalesce($4, display_name),
        qr_bin = case when $5 then $6 else qr_bin end, qr_account = case when $5 then $7 else qr_account end, qr_name = case when $5 then $8 else qr_name end
      where household_id = $1 and group_id = $2 and id = $3 returning id`,
      [hid, gid, id, b.displayName?.trim() ?? null, hasQr, b.qr?.bin ?? null, b.qr?.account ?? null, b.qr?.name?.trim() || null]));
    if (!rows.length) throw new ApiError(404, 'not_found');
    return { ok: true };
  }));

  // A participant who appears in an expense or settlement cannot be removed (FK): 422 invalid_reference.
  app.delete('/v1/households/:hid/splits/:gid/participants/:id', { schema: { params: GID_ID } }, async req => asUser(req, async q => {
    const { hid, gid, id } = req.params as { hid: string; gid: string; id: string };
    const rows = await guarded(() => q.query('delete from split_participants where household_id = $1 and group_id = $2 and id = $3 returning id', [hid, gid, id]));
    if (!rows.length) throw new ApiError(404, 'not_found');
    return { ok: true };
  }));

  // ---------- expenses ----------
  app.post('/v1/households/:hid/splits/:gid/expenses', {
    schema: { params: GID, body: { type: 'object', additionalProperties: false, required: ['payerId', 'amount', 'description', 'occurredOn', 'split'], properties: {
      payerId: UUID, amount: POSITIVE, description: { type: 'string', minLength: 1, maxLength: 120, pattern: '\\S' }, occurredOn: DATE,
      split: { oneOf: [
        { type: 'object', additionalProperties: false, required: ['mode', 'participantIds'], properties: { mode: { const: 'equal' },
          participantIds: { type: 'array', minItems: 1, maxItems: 100, uniqueItems: true, items: UUID } } },
        { type: 'object', additionalProperties: false, required: ['mode', 'shares'], properties: { mode: { const: 'custom' },
          shares: { type: 'array', minItems: 1, maxItems: 100, items: { type: 'object', additionalProperties: false, required: ['participantId', 'amount'],
            properties: { participantId: UUID, amount: { type: 'integer', minimum: 0, maximum: SPLIT_CAP } } } } } },
      ] } } } },
  }, async (req, reply) => asUser(req, async (q, a) => {
    const { hid, gid } = req.params as { hid: string; gid: string };
    const b = req.body as { payerId: string; amount: number; description: string; occurredOn: string;
      split: { mode: 'equal'; participantIds: string[] } | { mode: 'custom'; shares: { participantId: string; amount: number }[] } };
    let shares: [string, number][];
    if (b.split.mode === 'equal') {
      const ids = b.split.participantIds;
      const parts = ids.length === 1 ? [b.amount] : splitEqual(b.amount, ids.length);   // remainder goes to the first listed
      shares = ids.map((p, i) => [p, parts[i]!]);
    } else {
      shares = b.split.shares.map(s => [s.participantId, s.amount]);
      if (new Set(shares.map(s => s[0])).size !== shares.length) throw new ApiError(400, 'invalid_request', 'duplicate participant');
      if (shares.reduce((s, [, x]) => s + x, 0) !== b.amount) throw new ApiError(422, 'invariant_violation', 'shares must add up to the amount');
    }
    const [g] = await q.query<{ archived: boolean }>('select archived_at is not null archived from split_groups where household_id = $1 and id = $2', [hid, gid]);
    if (!g) throw new ApiError(404, 'not_found');
    if (g.archived) throw new ApiError(409, 'archived');
    const [e] = await guarded(() => q.query<{ id: string }>(
      `insert into split_expenses(group_id, household_id, payer_id, amount_minor, description, occurred_on, created_by)
       values ($1, $2, $3, $4, $5, $6, $7) returning id`, [gid, hid, b.payerId, b.amount, b.description.trim(), b.occurredOn, a.userId]));
    for (const [pid, amt] of shares) {
      await guarded(() => q.query('insert into split_shares(expense_id, participant_id, group_id, household_id, share_minor) values ($1, $2, $3, $4, $5)',
        [e!.id, pid, gid, hid, amt]));
    }
    reply.code(201);
    return { id: e!.id, shares: Object.fromEntries(shares) };
  }));

  app.delete('/v1/households/:hid/splits/:gid/expenses/:id', { schema: { params: GID_ID } }, async req => asUser(req, async q => {
    const { hid, gid, id } = req.params as { hid: string; gid: string; id: string };
    if (!(await q.query('delete from split_expenses where household_id = $1 and group_id = $2 and id = $3 returning id', [hid, gid, id])).length) throw new ApiError(404, 'not_found');
    return { ok: true };
  }));

  // ---------- settlements ----------
  app.post('/v1/households/:hid/splits/:gid/settlements', {
    schema: { params: GID, body: { type: 'object', additionalProperties: false, required: ['fromId', 'toId', 'amount', 'settledOn'], properties: {
      fromId: UUID, toId: UUID, amount: POSITIVE, settledOn: DATE, note: { type: 'string', maxLength: 120 } } } },
  }, async (req, reply) => asUser(req, async (q, a) => {
    const { hid, gid } = req.params as { hid: string; gid: string };
    const b = req.body as { fromId: string; toId: string; amount: number; settledOn: string; note?: string };
    if (b.fromId === b.toId) throw new ApiError(400, 'invalid_request');
    const [r] = await guarded(() => q.query<{ id: string }>(
      `insert into split_settlements(group_id, household_id, from_id, to_id, amount_minor, settled_on, note, created_by)
       values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`, [gid, hid, b.fromId, b.toId, b.amount, b.settledOn, b.note?.trim() || null, a.userId]));
    reply.code(201);
    return { id: r!.id };
  }));

  app.delete('/v1/households/:hid/splits/:gid/settlements/:id', { schema: { params: GID_ID } }, async req => asUser(req, async q => {
    const { hid, gid, id } = req.params as { hid: string; gid: string; id: string };
    if (!(await q.query('delete from split_settlements where household_id = $1 and group_id = $2 and id = $3 returning id', [hid, gid, id])).length) throw new ApiError(404, 'not_found');
    return { ok: true };
  }));
}
