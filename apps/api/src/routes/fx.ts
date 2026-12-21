// Multi-currency and reconciliation (migration 0010). Everything runs as the signed-in user (RLS). The ledger
// stays single-currency per entry; a converted movement is one or two ordinary entries plus an fx_conversions
// row the database checks. Rates come from the household, never from a market feed.
import type { FastifyInstance } from 'fastify';
import type { Q } from '../db.ts';
import type { AsUser } from '../app.ts';
import { ApiError } from '../errors.ts';
import { BASE, CURRENCIES, EXP, RATE, rateText, toBase, valueInBase } from '../ledger/fx.ts';
import { CLIENT_KEY, linesFor, postEntry, safeInt, visibleAccounts, type Account, type Line } from '../ledger/post.ts';

const UUID = { type: 'string', format: 'uuid' } as const;
const HID = { type: 'object', required: ['hid'], properties: { hid: UUID } } as const;
const DATE = { type: 'string', format: 'date' } as const;
const CUR = { type: 'string', enum: CURRENCIES.filter(c => c !== BASE) } as const;
export const FX_BODY = { type: 'object', additionalProperties: false, required: ['currency', 'rate'], properties: { currency: CUR, rate: RATE } } as const;

/** The household's clearing or adjustment account for a currency, created on first use (shared, equity). */
export async function systemAccount(q: Q, hid: string, kind: 'fx' | 'adj', currency: string): Promise<Account> {
  const key = `${kind}:${currency}`;
  const find = () => q.query<Account>(`select id, type, currency, visibility, name from accounts where household_id = $1 and system_key = $2`, [hid, key]);
  const [found] = await find();
  if (found) return found;
  const name = kind === 'fx' ? `Quy đổi ${currency}` : `Điều chỉnh đối soát ${currency}`;
  await q.query(`insert into accounts(household_id, visibility, name, type, currency, system_key) values ($1,'shared',$2,'equity',$3,$4)
    on conflict (household_id, system_key) do nothing`, [hid, name, currency, key]);
  const [made] = await find();
  if (!made) throw new ApiError(500, 'internal');
  return made;
}

export interface FxInput { kind: string; amount: number; accountId: string; otherAccountId: string; occurredOn: string; memo?: string; idempotencyKey: string; fx: { currency: string; rate: string } }

/** A movement typed in a foreign currency. `amount` is in that currency's minor units. Lines on accounts in the
 *  foreign currency carry the typed amount; lines on VND accounts carry the converted amount. */
export async function postConverted(q: Q, userId: string, hid: string, b: FxInput) {
  if (b.idempotencyKey.length > 125) throw new ApiError(400, 'invalid_request', 'idempotency key too long for a converted movement');
  const cur = b.fx.currency, rate = rateText(b.fx.rate);
  const base = toBase(b.amount, rate, cur);
  const accts = await visibleAccounts(q, hid, [b.accountId, b.otherAccountId]);
  const ideal = linesFor(b.kind, 1, { money: accts.get(b.accountId)!, other: accts.get(b.otherAccountId)! });
  const curOf = (l: Line) => accts.get(l.accountId)!.currency;
  if (ideal.some(l => curOf(l) !== cur && curOf(l) !== BASE)) throw new ApiError(422, 'currency_mismatch', `accounts must be in ${cur} or ${BASE}`);
  const foreign = ideal.filter(l => curOf(l) === cur);
  if (foreign.length === 2) throw new ApiError(422, 'currency_mismatch', 'both accounts are already in this currency; post it without a rate');
  if (foreign.length && [...accts.values()].some(a => a.visibility === 'private'))
    throw new ApiError(422, 'private_fx_unsupported', 'a private account cannot take part in a two-currency movement yet');
  const side = (l: Line, amount: number): Line => l.debit ? { accountId: l.accountId, debit: amount } : { accountId: l.accountId, credit: amount };
  const against = (l: Line, accountId: string, amount: number): Line => l.debit ? { accountId, credit: amount } : { accountId, debit: amount };

  let baseLines: Line[], foreignLines: Line[] | null = null;
  if (!foreign.length) baseLines = ideal.map(l => side(l, base));
  else {
    const f = foreign[0]!, v = ideal.find(l => l !== f)!;
    const [clearF, clearV] = [await systemAccount(q, hid, 'fx', cur), await systemAccount(q, hid, 'fx', BASE)];
    foreignLines = [side(f, b.amount), against(f, clearF.id, b.amount)];
    baseLines = [side(v, base), against(v, clearV.id, base)];
  }
  const head = { occurredOn: b.occurredOn, memo: b.memo };
  const r = await postEntry(q, userId, hid, { ...head, idempotencyKey: b.idempotencyKey, lines: baseLines });
  const fr = foreignLines ? await postEntry(q, userId, hid, { ...head, idempotencyKey: `fx:${b.idempotencyKey}`, lines: foreignLines }) : null;
  const fx = { currency: cur, amount: b.amount, rate, base };
  if (r.replayed || fr?.replayed) {
    const [c] = await q.query<{ currency: string; amount_minor: string; rate: string; foreign_entry_id: string | null }>(
      `select currency, amount_minor::text, rate::text, foreign_entry_id from fx_conversions where base_entry_id = $1`, [r.id]);
    if (!r.replayed || !c || c.currency !== cur || safeInt(c.amount_minor) !== b.amount || rateText(c.rate) !== rate || c.foreign_entry_id !== (fr?.id ?? null))
      throw new ApiError(409, 'idempotency_mismatch');
    return { id: r.id, foreignId: fr?.id ?? null, replayed: true, fx };
  }
  await q.query(`insert into fx_conversions(household_id, created_by, base_entry_id, foreign_entry_id, currency, amount_minor, rate, base_minor) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [hid, userId, r.id, fr?.id ?? null, cur, b.amount, rate, base]);
  return { id: r.id, foreignId: fr?.id ?? null, replayed: false, fx };
}

export interface EntryFx { currency: string; amount: number; rate: string; base: number; accountId: string | null; role: 'base' | 'foreign'; partnerId: string | null }

/** Conversion details for entries (and for reversals of converted entries), keyed by entry id. */
export async function fxFor(q: Q, entries: { id: string; reverses_entry_id?: string | null }[]): Promise<Map<string, EntryFx>> {
  const out = new Map<string, EntryFx>();
  const ids = [...new Set(entries.flatMap(e => [e.id, e.reverses_entry_id].filter((x): x is string => !!x)))];
  if (!ids.length) return out;
  const rows = await q.query<{ base_entry_id: string; foreign_entry_id: string | null; currency: string; amount_minor: string; rate: string; base_minor: string; account_id: string | null }>(`
    select c.base_entry_id, c.foreign_entry_id, c.currency, c.amount_minor::text, c.rate::text, c.base_minor::text,
      (select l.account_id from journal_lines l join accounts a on a.id = l.account_id where l.entry_id = c.foreign_entry_id and a.system_key is null limit 1) account_id
    from fx_conversions c where c.base_entry_id = any($1::uuid[]) or c.foreign_entry_id = any($1::uuid[])`, [ids]);
  const byEntry = new Map<string, EntryFx>();
  for (const c of rows) {
    const common = { currency: c.currency, amount: safeInt(c.amount_minor), rate: rateText(c.rate), base: safeInt(c.base_minor), accountId: c.account_id };
    byEntry.set(c.base_entry_id, { ...common, role: 'base', partnerId: c.foreign_entry_id });
    if (c.foreign_entry_id) byEntry.set(c.foreign_entry_id, { ...common, role: 'foreign', partnerId: c.base_entry_id });
  }
  for (const e of entries) { const f = byEntry.get(e.id) ?? (e.reverses_entry_id ? byEntry.get(e.reverses_entry_id) : undefined); if (f) out.set(e.id, f); }
  return out;
}

/** The other leg of a converted entry, if any. */
export async function fxPartner(q: Q, id: string): Promise<string | null> {
  const [c] = await q.query<{ base_entry_id: string; foreign_entry_id: string | null }>(
    `select base_entry_id, foreign_entry_id from fx_conversions where base_entry_id = $1 or foreign_entry_id = $1`, [id]);
  if (!c) return null;
  return c.base_entry_id === id ? c.foreign_entry_id : c.base_entry_id;
}

/** Latest known rate per currency: a rate the household typed wins over the last one used in a conversion. */
export async function latestRates(q: Q, hid: string) {
  const typed = await q.query<{ currency: string; rate: string; as_of: string }>(
    `select distinct on (currency) currency, rate::text, as_of::text from fx_rates where household_id = $1 order by currency, as_of desc`, [hid]);
  const used = await q.query<{ currency: string; rate: string; at: string }>(
    `select distinct on (c.currency) c.currency, c.rate::text, e.occurred_on::text at from fx_conversions c join journal_entries e on e.id = c.base_entry_id
     where c.household_id = $1 order by c.currency, e.occurred_on desc, c.created_at desc`, [hid]);
  const out = new Map<string, { rate: string; asOf: string; source: 'typed' | 'used' }>();
  for (const u of used) out.set(u.currency, { rate: rateText(u.rate), asOf: u.at, source: 'used' });
  for (const t of typed) { const u = out.get(t.currency); if (!u || t.as_of >= u.asOf) out.set(t.currency, { rate: rateText(t.rate), asOf: t.as_of, source: 'typed' }); }
  return out;
}

export function fxRoutes(app: FastifyInstance, { asUser }: { asUser: AsUser }) {
  const member = async (q: Q, hid: string) => { const [r] = await q.query<{ m: boolean }>('select is_member($1) m', [hid]); if (!r?.m) throw new ApiError(404, 'not_found'); };

  app.get('/v1/households/:hid/fx', { schema: { params: HID } }, async req => asUser(req, async q => {
    const { hid } = req.params as { hid: string };
    await member(q, hid);
    const latest = await latestRates(q, hid);
    const history = await q.query<{ currency: string; rate: string; as_of: string }>(
      `select currency, rate::text, as_of::text from fx_rates where household_id = $1 order by as_of desc, currency limit 60`, [hid]);
    return {
      base: BASE, currencies: CURRENCIES.map(code => ({ code, exp: EXP[code] })),
      rates: [...latest].map(([currency, r]) => ({ currency, ...r })),
      history: history.map(h => ({ currency: h.currency, rate: rateText(h.rate), asOf: h.as_of })),
    };
  }));

  app.put('/v1/households/:hid/fx/rates', {
    schema: { params: HID, body: { type: 'object', additionalProperties: false, required: ['currency', 'rate', 'asOf'], properties: { currency: CUR, rate: RATE, asOf: DATE } } },
  }, async req => asUser(req, async (q, a) => {
    const { hid } = req.params as { hid: string };
    const b = req.body as { currency: string; rate: string; asOf: string };
    await member(q, hid);
    const rate = rateText(b.rate);
    await q.query(`insert into fx_rates(household_id, currency, rate, as_of, created_by) values ($1,$2,$3,$4,$5)
      on conflict (household_id, currency, as_of) do update set rate = excluded.rate`, [hid, b.currency, rate, b.asOf, a.userId]);
    return { currency: b.currency, rate, asOf: b.asOf };
  }));

  const ACC = { type: 'object', required: ['hid', 'id'], properties: { hid: UUID, id: UUID } } as const;
  const moneyAccount = async (q: Q, hid: string, id: string) => {
    const [acct] = await q.query<{ id: string; name: string; type: string; currency: string; system_key: string | null }>(
      `select id, name, type, currency, system_key from accounts where household_id = $1 and id = $2`, [hid, id]);
    if (!acct) throw new ApiError(404, 'not_found');
    if (!['asset', 'liability'].includes(acct.type) || acct.system_key) throw new ApiError(422, 'invalid_account', 'only wallets and cards can be reconciled');
    return acct;
  };

  // What the book says at a date, the last reconciliations, and the movements since the last one (for ticking off).
  app.get('/v1/households/:hid/accounts/:id/reconcile', {
    schema: { params: ACC, querystring: { type: 'object', additionalProperties: false, required: ['asOf'], properties: { asOf: DATE } } },
  }, async req => asUser(req, async q => {
    const { hid, id } = req.params as { hid: string; id: string };
    const asOf = (req.query as { asOf: string }).asOf;
    const acct = await moneyAccount(q, hid, id);
    const [bal] = await q.query<{ b: string }>(`select account_book_balance($1, $2)::text b`, [id, asOf]);
    const history = await q.query<{ id: string; as_of: string; statement_minor: string; book_minor: string; adjustment_entry_id: string | null; created_at: string }>(
      `select id, as_of::text, statement_minor::text, book_minor::text, adjustment_entry_id, created_at from reconciliations where account_id = $1 order by as_of desc, created_at desc limit 12`, [id]);
    const since = history.find(h => h.as_of <= asOf)?.as_of ?? null;
    const sign = acct.type === 'liability' ? 'l.credit - l.debit' : 'l.debit - l.credit';
    const moves = await q.query<{ entry_id: string; occurred_on: string; memo: string | null; amount: string }>(`
      select e.id entry_id, e.occurred_on::text, e.memo, sum(${sign})::text amount
      from journal_lines l join journal_entries e on e.id = l.entry_id
      where l.account_id = $1 and e.occurred_on <= $2 and ($3::date is null or e.occurred_on > $3::date)
      group by e.id, e.occurred_on, e.memo, e.created_at order by e.occurred_on desc, e.created_at desc limit 201`, [id, asOf, since]);
    return {
      account: { id: acct.id, name: acct.name, type: acct.type, currency: acct.currency }, asOf, book: safeInt(bal!.b), since,
      movements: moves.slice(0, 200).map(m => ({ entryId: m.entry_id, occurredOn: m.occurred_on, memo: m.memo, amount: safeInt(m.amount) })), truncated: moves.length > 200,
      history: history.map(h => ({ id: h.id, asOf: h.as_of, statement: safeInt(h.statement_minor), book: safeInt(h.book_minor), adjusted: !!h.adjustment_entry_id, createdAt: h.created_at })),
    };
  }));

  // Record a reconciliation. With adjust=true and a gap, Vioi posts one adjustment entry dated asOf that closes it
  // exactly (the database checks that); without it the gap is only recorded.
  app.post('/v1/households/:hid/accounts/:id/reconcile', {
    schema: { params: ACC, body: { type: 'object', additionalProperties: false, required: ['asOf', 'statement', 'idempotencyKey'], properties: {
      asOf: DATE, statement: { type: 'integer', minimum: -Number.MAX_SAFE_INTEGER, maximum: Number.MAX_SAFE_INTEGER }, adjust: { type: 'boolean' }, idempotencyKey: { ...CLIENT_KEY, maxLength: 120 } } } },
  }, async (req, reply) => asUser(req, async (q, a) => {
    const { hid, id } = req.params as { hid: string; id: string };
    const b = req.body as { asOf: string; statement: number; adjust?: boolean; idempotencyKey: string };
    const acct = await moneyAccount(q, hid, id);
    const [prior] = await q.query<{ id: string; account_id: string; as_of: string; statement_minor: string; book_minor: string; adjustment_entry_id: string | null }>(
      `select id, account_id, as_of::text, statement_minor::text, book_minor::text, adjustment_entry_id from reconciliations where household_id = $1 and idempotency_key = $2`, [hid, b.idempotencyKey]);
    const shape = (r: NonNullable<typeof prior>, replayed: boolean) => {
      const book = safeInt(r.book_minor), statement = safeInt(r.statement_minor);
      return { id: r.id, asOf: r.as_of, statement, book, difference: statement - book, adjustmentEntryId: r.adjustment_entry_id, replayed };
    };
    if (prior) {
      if (prior.account_id !== id || prior.as_of !== b.asOf || safeInt(prior.statement_minor) !== b.statement) throw new ApiError(409, 'idempotency_mismatch');
      return shape(prior, true);
    }
    const [bal] = await q.query<{ b: string }>(`select account_book_balance($1, $2)::text b`, [id, b.asOf]);
    const diff = b.statement - safeInt(bal!.b);
    if (!Number.isSafeInteger(diff)) throw new ApiError(422, 'invariant_violation', 'amount exceeds safe range');
    let adjustment: string | null = null;
    if (b.adjust && diff !== 0) {
      const adj = await systemAccount(q, hid, 'adj', acct.currency);
      const up = acct.type === 'liability' ? diff < 0 : diff > 0;            // does the account's own side grow by debit?
      const amt = Math.abs(diff);
      const lines: Line[] = up ? [{ accountId: id, debit: amt }, { accountId: adj.id, credit: amt }] : [{ accountId: id, credit: amt }, { accountId: adj.id, debit: amt }];
      const r = await postEntry(q, a.userId, hid, { occurredOn: b.asOf, memo: 'Điều chỉnh đối soát', idempotencyKey: `fx:rc:${b.idempotencyKey}`, lines });
      if (r.replayed) throw new ApiError(409, 'conflict');
      adjustment = r.id;
    }
    const [row] = await q.query<NonNullable<typeof prior>>(
      `insert into reconciliations(household_id, account_id, created_by, as_of, statement_minor, adjustment_entry_id, idempotency_key) values ($1,$2,$3,$4,$5,$6,$7)
       returning id, account_id, as_of::text, statement_minor::text, book_minor::text, adjustment_entry_id`, [hid, id, a.userId, b.asOf, b.statement, adjustment, b.idempotencyKey]);
    reply.code(201);
    return shape(row!, false);
  }));
}

/** Net-worth lines for money accounts in any currency: the native balance, and its VND value when a rate is known. */
export async function valuedBalances(q: Q, hid: string, rows: { id: string; name: string; type: string; currency: string; balance: number }[]) {
  const rates = rows.some(r => r.currency !== BASE) ? await latestRates(q, hid) : new Map();
  return rows.map(r => {
    if (r.currency === BASE) return { accountId: r.id, name: r.name, type: r.type, currency: r.currency, native: r.balance, balance: r.balance, rate: null, rateAsOf: null };
    const rt = rates.get(r.currency);
    return { accountId: r.id, name: r.name, type: r.type, currency: r.currency, native: r.balance, balance: rt ? valueInBase(r.balance, rt.rate, r.currency) : null, rate: rt?.rate ?? null, rateAsOf: rt?.asOf ?? null };
  });
}
