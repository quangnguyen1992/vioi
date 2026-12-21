// M3 manual assets and loans, net worth (unknown values are counted as missing, never as zero) and loan
// schedules. Percentages travel as decimal strings ("10.5") and are stored as integers in 10^-6 percent;
// all arithmetic is finance-core's exact integer math. RLS decides scope (shared vs private-to-owner);
// scope and owner are immutable (trigger), so PATCH never touches them.
import type { FastifyInstance } from 'fastify';
import { FinanceError, loanSchedule, netWorth, percentUnits } from '@vioi/finance-core';
import type { AsUser } from '../app.ts';
import type { Q } from '../db.ts';
import { ApiError } from '../errors.ts';
import { safeInt } from '../ledger/post.ts';

const UUID = { type: 'string', format: 'uuid' } as const;
const DATE = { type: 'string', format: 'date' } as const;
const HID = { type: 'object', required: ['hid'], properties: { hid: UUID } } as const;
const HID_ID = { type: 'object', required: ['hid', 'id'], properties: { hid: UUID, id: UUID } } as const;
// 10^14 đồng (100 nghìn tỷ) per item: far above any household asset, and it keeps sums well inside safe
// integers so one member cannot make the shared summary unreadable with absurd values (M3 review #3).
export const ITEM_CAP = 100_000_000_000_000;
const MONEY = { type: 'integer', minimum: 0, maximum: ITEM_CAP } as const;
const POSITIVE = { type: 'integer', minimum: 1, maximum: ITEM_CAP } as const;
const PCT = { type: 'string', pattern: '^\\d{1,3}(\\.\\d{1,6})?$' } as const;
const NAME = { type: 'string', minLength: 1, maxLength: 80, pattern: '\\S' } as const;
// null first: Fastify's Ajv coerces types, and with the value schema first a null would become 0 (unknown ≠ zero)
const NULLABLE = <T extends object>(s: T) => ({ anyOf: [{ type: 'null' }, s] });

/** 10^-6 percent units back to an exact decimal string. */
export const pct = (units: number) => {
  const w = Math.floor(units / 1e6), f = String(units % 1e6).padStart(6, '0').replace(/0+$/, '');
  return f ? `${w}.${f}` : String(w);
};
const nint = (v: unknown) => (v == null ? null : safeInt(v));

const ASSET_COLS = `id, visibility, name, kind, status, value_minor::text v, ownership_units, valued_on, note, updated_at`;
const LOAN_COLS = `id, visibility, name, lender, principal_minor::text p, annual_rate_units, months, method, start_on, balance_minor::text b, asset_id, updated_at`;
type AssetRow = { id: string; visibility: string; name: string; kind: string; status: string; v: string | null; ownership_units: number; valued_on: Date | null; note: string | null; updated_at: string };
type LoanRow = { id: string; visibility: string; name: string; lender: string | null; p: string; annual_rate_units: number; months: number; method: string; start_on: Date; b: string | null; asset_id: string | null; updated_at: string };
const iso = (d: Date | string | null) => (d == null ? null : (d instanceof Date ? d.toISOString() : String(d)).slice(0, 10));
const assetOut = (r: AssetRow) => ({ id: r.id, private: r.visibility === 'private', name: r.name, kind: r.kind, status: r.status, value: nint(r.v),
  ownership: pct(r.ownership_units), valuedOn: iso(r.valued_on), note: r.note, updatedAt: r.updated_at });
const loanOut = (r: LoanRow) => ({ id: r.id, private: r.visibility === 'private', name: r.name, lender: r.lender, principal: safeInt(r.p),
  rate: pct(r.annual_rate_units), months: r.months, method: r.method, startOn: iso(r.start_on), balance: nint(r.b), assetId: r.asset_id, updatedAt: r.updated_at });

// RLS refuses a write that references an asset the caller cannot see, or a shared loan on a private asset
async function guarded<T>(fn: () => Promise<T>): Promise<T> {
  try { return await fn(); } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === '42501' || code === '23503') throw new ApiError(422, 'invalid_reference');
    throw e;
  }
}

/** Builds "col = $n" pairs from a PATCH body; keys absent from the body are left alone. */
function sets(body: Record<string, unknown>, map: Record<string, [string, (v: unknown) => unknown]>, start: number) {
  const cols: string[] = [], vals: unknown[] = [];
  for (const [k, [col, conv]] of Object.entries(map)) if (k in body) { vals.push(conv(body[k])); cols.push(`${col} = $${start + vals.length - 1}`); }
  if (!cols.length) throw new ApiError(400, 'invalid_request');
  return { cols: cols.join(', '), vals };
}
const id = (v: unknown) => v;
const trimOrNull = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const rate = (v: unknown) => percentUnits(v, 0, 100, 'Lãi suất');
const own = (v: unknown) => percentUnits(v, 0, 100, 'Tỷ lệ sở hữu');

async function listAll(q: Q, hid: string) {
  const assets = await q.query<AssetRow>(`select ${ASSET_COLS} from assets where household_id = $1 order by created_at, id`, [hid]);
  const loans = await q.query<LoanRow>(`select ${LOAN_COLS} from loans where household_id = $1 order by created_at, id`, [hid]);
  return { assets: assets.map(assetOut), loans: loans.map(loanOut) };
}

export function assetRoutes(app: FastifyInstance, { asUser }: { asUser: AsUser }) {
  // The summary covers what the caller can see: shared items plus their own private ones.
  app.get('/v1/households/:hid/assets', { schema: { params: HID } }, async req => asUser(req, async q => {
    const { assets, loans } = await listAll(q, (req.params as { hid: string }).hid);
    // the lists stay readable even if the totals cannot be computed exactly (pre-cap rows, many huge items)
    let nw: ReturnType<typeof netWorth> | null = null;
    try { nw = netWorth(assets.map(a => ({ status: a.status, value: a.value, ownership: a.ownership })), loans.map(l => ({ balance: l.balance }))); }
    catch (e) { if (!(e instanceof FinanceError)) throw e; }
    return { assets, loans, netWorth: nw };
  }));

  const assetBody = {
    name: NAME, kind: { enum: ['property', 'vehicle', 'deposit', 'gold', 'securities', 'other'] }, status: { enum: ['owned', 'watchlist'] },
    value: NULLABLE(MONEY), ownership: PCT, valuedOn: NULLABLE(DATE), note: NULLABLE({ type: 'string', maxLength: 500 }),
  };
  app.post('/v1/households/:hid/assets', {
    schema: { params: HID, body: { type: 'object', additionalProperties: false, required: ['name', 'kind'], properties: { ...assetBody, private: { type: 'boolean' } } } },
  }, async (req, reply) => asUser(req, async (q, a) => {
    const b = req.body as { name: string; kind: string; status?: string; value?: number | null; ownership?: string; valuedOn?: string | null; note?: string | null; private?: boolean };
    const [r] = await guarded(() => q.query<{ id: string }>(
      `insert into assets(household_id, visibility, owner_user_id, name, kind, status, value_minor, ownership_units, valued_on, note, created_by)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) returning id`,
      [(req.params as { hid: string }).hid, b.private ? 'private' : 'shared', b.private ? a.userId : null, b.name.trim(), b.kind, b.status ?? 'owned',
        b.value ?? null, b.ownership == null ? 100_000_000 : own(b.ownership), b.valuedOn ?? null, trimOrNull(b.note), a.userId]));
    reply.code(201);
    return { id: r!.id };
  }));

  app.patch('/v1/households/:hid/assets/:id', {
    schema: { params: HID_ID, body: { type: 'object', additionalProperties: false, properties: assetBody } },
  }, async req => asUser(req, async q => {
    const { hid, id: aid } = req.params as { hid: string; id: string };
    const { cols, vals } = sets(req.body as Record<string, unknown>, {
      name: ['name', v => String(v).trim()], kind: ['kind', id], status: ['status', id], value: ['value_minor', id],
      ownership: ['ownership_units', own], valuedOn: ['valued_on', id], note: ['note', trimOrNull] }, 3);
    const rows = await q.query(`update assets set ${cols}, updated_at = now() where household_id = $1 and id = $2 returning id`, [hid, aid, ...vals]);
    if (!rows.length) throw new ApiError(404, 'not_found');
    return { ok: true };
  }));

  app.delete('/v1/households/:hid/assets/:id', { schema: { params: HID_ID } }, async req => asUser(req, async q => {
    const { hid, id: aid } = req.params as { hid: string; id: string };
    if (!(await q.query(`delete from assets where household_id = $1 and id = $2 returning id`, [hid, aid])).length) throw new ApiError(404, 'not_found');
    return { ok: true };
  }));

  const loanBody = {
    name: NAME, lender: NULLABLE({ type: 'string', maxLength: 80 }), principal: POSITIVE, rate: PCT, months: { type: 'integer', minimum: 1, maximum: 600 },
    method: { enum: ['annuity', 'equal-principal'] }, startOn: DATE, balance: NULLABLE(MONEY), assetId: NULLABLE(UUID),
  };
  app.post('/v1/households/:hid/loans', {
    schema: { params: HID, body: { type: 'object', additionalProperties: false, required: ['name', 'principal', 'rate', 'months', 'startOn'], properties: { ...loanBody, private: { type: 'boolean' } } } },
  }, async (req, reply) => asUser(req, async (q, a) => {
    const b = req.body as { name: string; lender?: string | null; principal: number; rate: string; months: number; method?: string; startOn: string; balance?: number | null; assetId?: string | null; private?: boolean };
    const [r] = await guarded(() => q.query<{ id: string }>(
      `insert into loans(household_id, visibility, owner_user_id, name, lender, principal_minor, annual_rate_units, months, method, start_on, balance_minor, asset_id, created_by)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) returning id`,
      [(req.params as { hid: string }).hid, b.private ? 'private' : 'shared', b.private ? a.userId : null, b.name.trim(), trimOrNull(b.lender),
        b.principal, rate(b.rate), b.months, b.method ?? 'annuity', b.startOn, b.balance ?? null, b.assetId ?? null, a.userId]));
    reply.code(201);
    return { id: r!.id };
  }));

  app.patch('/v1/households/:hid/loans/:id', {
    schema: { params: HID_ID, body: { type: 'object', additionalProperties: false, properties: loanBody } },
  }, async req => asUser(req, async q => {
    const { hid, id: lid } = req.params as { hid: string; id: string };
    const { cols, vals } = sets(req.body as Record<string, unknown>, {
      name: ['name', v => String(v).trim()], lender: ['lender', trimOrNull], principal: ['principal_minor', id], rate: ['annual_rate_units', rate],
      months: ['months', id], method: ['method', id], startOn: ['start_on', id], balance: ['balance_minor', id], assetId: ['asset_id', id] }, 3);
    const rows = await guarded(() => q.query(`update loans set ${cols}, updated_at = now() where household_id = $1 and id = $2 returning id`, [hid, lid, ...vals]));
    if (!rows.length) throw new ApiError(404, 'not_found');
    return { ok: true };
  }));

  app.delete('/v1/households/:hid/loans/:id', { schema: { params: HID_ID } }, async req => asUser(req, async q => {
    const { hid, id: lid } = req.params as { hid: string; id: string };
    if (!(await q.query(`delete from loans where household_id = $1 and id = $2 returning id`, [hid, lid])).length) throw new ApiError(404, 'not_found');
    return { ok: true };
  }));

  app.get('/v1/households/:hid/loans/:id/schedule', { schema: { params: HID_ID } }, async req => asUser(req, async q => {
    const { hid, id: lid } = req.params as { hid: string; id: string };
    const [r] = await q.query<LoanRow>(`select ${LOAN_COLS} from loans where household_id = $1 and id = $2`, [hid, lid]);
    if (!r) throw new ApiError(404, 'not_found');
    return loanSchedule(safeInt(r.p), pct(r.annual_rate_units), r.months, r.method);
  }));
}
