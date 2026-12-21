// M2 planning: budgets, goals and recurring rules (mutable household settings) plus the recurring runner,
// which turns due rules into ledger entries. RLS decides who may read/write each row and which accounts a
// row may reference; the API only shapes requests. Runner keys are deterministic (rec:<rule>:<date>), so a
// retried or concurrent run never posts the same occurrence twice.
import type { FastifyInstance } from 'fastify';
import type { AsUser } from '../app.ts';
import type { Q } from '../db.ts';
import { ApiError } from '../errors.ts';
import { postEntry, safeInt, visibleAccounts } from '../ledger/post.ts';

const UUID = { type: 'string', format: 'uuid' } as const;
const DATE = { type: 'string', format: 'date' } as const;
const HID = { type: 'object', required: ['hid'], properties: { hid: UUID } } as const;
const HID_ID = { type: 'object', required: ['hid', 'id'], properties: { hid: UUID, id: UUID } } as const;
const POSITIVE = { type: 'integer', minimum: 1, maximum: Number.MAX_SAFE_INTEGER } as const;
const MONTH = { type: 'string', pattern: '^\\d{4}-(0[1-9]|1[0-2])$' } as const;

/** Next occurrence after `on` (ISO date). Monthly rules use day_of_month 1–28, so every month has the day. */
export function advance(on: string, cadence: 'weekly' | 'monthly', dayOfMonth: number | null): string {
  const d = new Date(`${on}T00:00:00Z`);
  if (cadence === 'weekly') d.setUTCDate(d.getUTCDate() + 7);
  else { d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(dayOfMonth!); }
  return d.toISOString().slice(0, 10);
}

/** Today in Asia/Ho_Chi_Minh (UTC+7, no DST). */
export function todayVN(nowMs = Date.now()) { return new Date(nowMs + 7 * 3600_000).toISOString().slice(0, 10); }

const notFound = (rows: unknown[]) => { if (!rows.length) throw new ApiError(404, 'not_found'); };
// RLS rejects a write that references an account the caller cannot use (42501 "new row violates row-level security")
async function guarded<T>(fn: () => Promise<T>): Promise<T> {
  try { return await fn(); } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === '42501') throw new ApiError(422, 'invalid_reference');
    if (code === '23505') throw new ApiError(409, 'conflict');
    if (code === '23503') throw new ApiError(422, 'invalid_reference');
    throw e;
  }
}

export function planningRoutes(app: FastifyInstance, { asUser, now = Date.now }: { asUser: AsUser; now?: () => number }) {
  // ---------- budgets ----------
  app.get('/v1/households/:hid/budgets', {
    schema: { params: HID, querystring: { type: 'object', additionalProperties: false, required: ['month'], properties: { month: MONTH } } },
  }, async req => asUser(req, async q => {
    const { hid } = req.params as { hid: string };
    const rows = await q.query<{ id: string; account_id: string; limit_minor: string }>(
      `select id, account_id, limit_minor::text from budgets where household_id = $1 and month = $2 order by created_at, id`, [hid, `${(req.query as { month: string }).month}-01`]);
    return { budgets: rows.map(r => ({ id: r.id, accountId: r.account_id, limit: safeInt(r.limit_minor) })) };
  }));

  // upsert: one budget per expense category per month
  app.put('/v1/households/:hid/budgets', {
    schema: { params: HID, body: { type: 'object', additionalProperties: false, required: ['accountId', 'month', 'limit'], properties: { accountId: UUID, month: MONTH, limit: POSITIVE } } },
  }, async req => asUser(req, async (q, a) => {
    const { hid } = req.params as { hid: string };
    const b = req.body as { accountId: string; month: string; limit: number };
    const [row] = await guarded(() => q.query<{ id: string }>(
      `insert into budgets(household_id, account_id, month, limit_minor, created_by) values ($1,$2,$3,$4,$5)
       on conflict (household_id, account_id, month) do update set limit_minor = excluded.limit_minor returning id`,
      [hid, b.accountId, `${b.month}-01`, b.limit, a.userId]));
    return { id: row!.id };
  }));

  app.delete('/v1/households/:hid/budgets/:id', { schema: { params: HID_ID } }, async req => asUser(req, async q => {
    const { hid, id } = req.params as { hid: string; id: string };
    notFound(await q.query(`delete from budgets where id = $1 and household_id = $2 returning id`, [id, hid]));
    return { ok: true };
  }));

  // ---------- goals ----------
  app.get('/v1/households/:hid/goals', { schema: { params: HID } }, async req => asUser(req, async q => {
    const { hid } = req.params as { hid: string };
    const rows = await q.query<{ id: string; name: string; target_minor: string; due_on: string | null; account_id: string | null; closed_at: string | null }>(
      `select id, name, target_minor::text, due_on::text, account_id, closed_at from goals where household_id = $1 order by created_at, id`, [hid]);
    return { goals: rows.map(r => ({ id: r.id, name: r.name, target: safeInt(r.target_minor), dueOn: r.due_on, accountId: r.account_id, closed: r.closed_at !== null })) };
  }));

  app.post('/v1/households/:hid/goals', {
    schema: { params: HID, body: { type: 'object', additionalProperties: false, required: ['name', 'target'], properties: {
      name: { type: 'string', minLength: 1, maxLength: 80 }, target: POSITIVE, dueOn: DATE, accountId: UUID } } },
  }, async (req, reply) => asUser(req, async (q, a) => {
    const { hid } = req.params as { hid: string };
    const b = req.body as { name: string; target: number; dueOn?: string; accountId?: string };
    const [row] = await guarded(() => q.query<{ id: string }>(
      `insert into goals(household_id, name, target_minor, due_on, account_id, created_by) values ($1,$2,$3,$4,$5,$6) returning id`,
      [hid, b.name.trim(), b.target, b.dueOn ?? null, b.accountId ?? null, a.userId]));
    reply.code(201);
    return { id: row!.id };
  }));

  app.patch('/v1/households/:hid/goals/:id', {
    schema: { params: HID_ID, body: { type: 'object', additionalProperties: false, minProperties: 1, properties: {
      name: { type: 'string', minLength: 1, maxLength: 80 }, target: POSITIVE, dueOn: { anyOf: [{ type: 'null' }, DATE] }, closed: { type: 'boolean' } } } },
  }, async req => asUser(req, async q => {
    const { hid, id } = req.params as { hid: string; id: string };
    const b = req.body as { name?: string; target?: number; dueOn?: string | null; closed?: boolean };
    notFound(await guarded(() => q.query(
      `update goals set name = coalesce($3, name), target_minor = coalesce($4, target_minor),
         due_on = case when $5::boolean then $6::date else due_on end,
         closed_at = case when $7::boolean is null then closed_at when $7 then coalesce(closed_at, now()) else null end
       where id = $1 and household_id = $2 returning id`,
      [id, hid, b.name?.trim() ?? null, b.target ?? null, 'dueOn' in b, b.dueOn ?? null, b.closed ?? null])));
    return { ok: true };
  }));

  app.delete('/v1/households/:hid/goals/:id', { schema: { params: HID_ID } }, async req => asUser(req, async q => {
    const { hid, id } = req.params as { hid: string; id: string };
    notFound(await q.query(`delete from goals where id = $1 and household_id = $2 returning id`, [id, hid]));
    return { ok: true };
  }));

  // ---------- recurring rules ----------
  app.get('/v1/households/:hid/recurring', { schema: { params: HID } }, async req => asUser(req, async q => {
    const { hid } = req.params as { hid: string };
    const rows = await q.query<{ id: string; kind: string; amount_minor: string; from_account_id: string; to_account_id: string; memo: string | null; cadence: string; day_of_month: number | null; next_on: string; active: boolean; visibility: string }>(
      `select id, kind, amount_minor::text, from_account_id, to_account_id, memo, cadence, day_of_month, next_on::text, active, visibility
       from recurring_rules where household_id = $1 order by next_on, id`, [hid]);
    return { rules: rows.map(r => ({ id: r.id, kind: r.kind, amount: safeInt(r.amount_minor), fromAccountId: r.from_account_id, toAccountId: r.to_account_id,
      memo: r.memo, cadence: r.cadence, dayOfMonth: r.day_of_month, nextOn: r.next_on, active: r.active, private: r.visibility === 'private' })) };
  }));

  app.post('/v1/households/:hid/recurring', {
    schema: { params: HID, body: { type: 'object', additionalProperties: false, required: ['kind', 'amount', 'fromAccountId', 'toAccountId', 'cadence', 'startOn'], properties: {
      kind: { enum: ['income', 'expense', 'transfer'] }, amount: POSITIVE, fromAccountId: UUID, toAccountId: UUID, memo: { type: 'string', maxLength: 200 },
      cadence: { enum: ['weekly', 'monthly'] }, startOn: DATE } } },
  }, async (req, reply) => asUser(req, async (q, a) => {
    const { hid } = req.params as { hid: string };
    const b = req.body as { kind: string; amount: number; fromAccountId: string; toAccountId: string; memo?: string; cadence: 'weekly' | 'monthly'; startOn: string };
    if (b.fromAccountId === b.toAccountId) throw new ApiError(422, 'invalid_account', 'accounts must differ');
    const accts = await visibleAccounts(q, hid, [b.fromAccountId, b.toAccountId]);
    const from = accts.get(b.fromAccountId)!, to = accts.get(b.toAccountId)!;
    const money = ['asset', 'liability'];
    const shape = b.kind === 'expense' ? money.includes(from.type) && to.type === 'expense'
      : b.kind === 'income' ? from.type === 'income' && money.includes(to.type)
      : money.includes(from.type) && money.includes(to.type);
    if (!shape) throw new ApiError(422, 'invalid_account', `accounts do not fit a ${b.kind} rule`);
    if (from.currency !== to.currency) throw new ApiError(422, 'invariant_violation', 'mixed currencies');
    const day = b.cadence === 'monthly' ? Number(b.startOn.slice(8, 10)) : null;
    if (day !== null && day > 28) throw new ApiError(422, 'invalid_parameter', 'monthly rules start on day 1–28');
    const visibility = from.visibility === 'private' || to.visibility === 'private' ? 'private' : 'shared';
    const [row] = await guarded(() => q.query<{ id: string }>(
      `insert into recurring_rules(household_id, created_by, visibility, kind, amount_minor, from_account_id, to_account_id, memo, cadence, day_of_month, next_on)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
      [hid, a.userId, visibility, b.kind, b.amount, b.fromAccountId, b.toAccountId, b.memo ?? null, b.cadence, day, b.startOn]));
    reply.code(201);
    return { id: row!.id };
  }));

  app.patch('/v1/households/:hid/recurring/:id', {
    schema: { params: HID_ID, body: { type: 'object', additionalProperties: false, minProperties: 1, properties: { active: { type: 'boolean' }, amount: POSITIVE, memo: { type: ['string', 'null'], maxLength: 200 } } } },
  }, async req => asUser(req, async q => {
    const { hid, id } = req.params as { hid: string; id: string };
    const b = req.body as { active?: boolean; amount?: number; memo?: string | null };
    notFound(await guarded(() => q.query(`update recurring_rules set active = coalesce($3, active), amount_minor = coalesce($4, amount_minor), memo = case when $5::boolean then nullif(btrim($6::text), '') else memo end
      where id = $1 and household_id = $2 returning id`, [id, hid, b.active ?? null, b.amount ?? null, 'memo' in b, b.memo ?? null])));
    return { ok: true };
  }));

  app.delete('/v1/households/:hid/recurring/:id', { schema: { params: HID_ID } }, async req => asUser(req, async q => {
    const { hid, id } = req.params as { hid: string; id: string };
    notFound(await q.query(`delete from recurring_rules where id = $1 and household_id = $2 returning id`, [id, hid]));
    return { ok: true };
  }));

  // Posts every due occurrence (next_on <= asOf, asOf <= today in Vietnam) of the rules the caller can see,
  // in one transaction, at most 400 occurrences per call. Rows are locked so concurrent runs serialize.
  app.post('/v1/households/:hid/recurring/run', {
    schema: { params: HID, body: { type: 'object', additionalProperties: false, properties: { asOf: DATE } } },
  }, async req => asUser(req, async (q, a) => {
    const { hid } = req.params as { hid: string };
    const today = todayVN(now());
    const asOf = (req.body as { asOf?: string } | undefined)?.asOf ?? today;
    if (asOf > today) throw new ApiError(422, 'invalid_parameter', 'asOf cannot be in the future');
    return runDue(q, a.userId, hid, asOf);
  }));
}

export async function runDue(q: Q, userId: string, hid: string, asOf: string) {
  const rules = await q.query<{ id: string; amount_minor: string; from_account_id: string; to_account_id: string; memo: string | null; cadence: 'weekly' | 'monthly'; day_of_month: number | null; next_on: string }>(
    `select id, amount_minor::text, from_account_id, to_account_id, memo, cadence, day_of_month, next_on::text from recurring_rules
     where household_id = $1 and active and next_on <= $2 order by next_on, id for update`, [hid, asOf]);
  let posted = 0, replayed = 0;
  for (const r of rules) {
    let on = r.next_on;
    const amount = safeInt(r.amount_minor);
    while (on <= asOf) {
      if (posted + replayed >= 400) throw new ApiError(422, 'too_many_occurrences', 'run again with an earlier asOf');
      const res = await postEntry(q, userId, hid, { occurredOn: on, memo: r.memo, idempotencyKey: `rec:${r.id}:${on}`,
        lines: [{ accountId: r.to_account_id, debit: amount }, { accountId: r.from_account_id, credit: amount }] });
      if (res.replayed) replayed++; else posted++;
      on = advance(on, r.cadence, r.day_of_month);
    }
    await q.query(`update recurring_rules set next_on = $2 where id = $1`, [r.id, on]);
  }
  return { posted, replayed, rules: rules.length };
}
