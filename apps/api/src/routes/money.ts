// M2 money routes: simple transactions, reversal, Vietnamese quick input, CSV import, monthly summary.
// All queries run as the signed-in user (RLS). Arithmetic on amounts is integer only (SQL bigint/numeric,
// converted with safeInt); nothing is estimated or delegated to AI. Quick input only suggests a category: the
// person's own history, then keyword rules, then (only with the ai_assist consent and within the monthly
// allowance) an AI pick among the book's own categories. Amounts always come from the deterministic parser.
import { createHash } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { memoKey, parseVietnamese, suggestCategory } from '@vioi/finance-core';
import type { AsUser } from '../app.ts';
import { ApiError } from '../errors.ts';
import { AI_FREE_MONTHLY, AI_PLUS_MONTHLY, scrubForAi, type Categorizer } from '../ai.ts';
import { CLIENT_KEY, linesFor, postEntry, safeInt, visibleAccounts } from '../ledger/post.ts';
import { CsvFormatError, readStatement } from '../ledger/csv.ts';
import { FX_BODY, fxFor, fxPartner, postConverted, valuedBalances } from './fx.ts';

const UUID = { type: 'string', format: 'uuid' } as const;
const HID = { type: 'object', required: ['hid'], properties: { hid: UUID } } as const;
const KEY = CLIENT_KEY;
const POSITIVE = { type: 'integer', minimum: 1, maximum: Number.MAX_SAFE_INTEGER } as const;

export function monthRange(month: string): [string, string] {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m || +m[2]! < 1 || +m[2]! > 12 || +m[1]! < 2000 || +m[1]! > 2100) throw new ApiError(400, 'invalid_parameter');
  const y = +m[1]!, mo = +m[2]!;
  const next = mo === 12 ? `${y + 1}-01-01` : `${y}-${String(mo + 1).padStart(2, '0')}-01`;
  return [`${month}-01`, next];
}

// Reads that are only meaningful for a member: a non-member gets 404 instead of an empty (RLS-filtered) result.
async function memberOr404(q: { query: <T>(sql: string, p?: unknown[]) => Promise<T[]> }, hid: string) {
  const [r] = await q.query<{ m: boolean }>('select is_member($1) m', [hid]);
  if (!r?.m) throw new ApiError(404, 'not_found');
}

export function moneyRoutes(app: FastifyInstance, { asUser, categorizer }: { asUser: AsUser; categorizer?: Categorizer | undefined }) {
  app.post('/v1/households/:hid/transactions', {
    schema: { params: HID, body: { type: 'object', additionalProperties: false, required: ['kind', 'amount', 'accountId', 'otherAccountId', 'occurredOn', 'idempotencyKey'], properties: {
      kind: { enum: ['income', 'expense', 'refund', 'transfer'] }, amount: POSITIVE, accountId: UUID, otherAccountId: UUID,
      occurredOn: { type: 'string', format: 'date' }, memo: { type: 'string', maxLength: 500 }, idempotencyKey: KEY, fx: FX_BODY } } },
  }, async (req, reply) => asUser(req, async (q, a) => {
    const { hid } = req.params as { hid: string };
    const b = req.body as { kind: string; amount: number; accountId: string; otherAccountId: string; occurredOn: string; memo?: string; idempotencyKey: string; fx?: { currency: string; rate: string } };
    if (b.fx) {
      const r = await postConverted(q, a.userId, hid, { ...b, fx: b.fx });
      reply.code(r.replayed ? 200 : 201);
      return r;
    }
    const accts = await visibleAccounts(q, hid, [b.accountId, b.otherAccountId]);
    const lines = linesFor(b.kind, b.amount, { money: accts.get(b.accountId)!, other: accts.get(b.otherAccountId)! });
    const r = await postEntry(q, a.userId, hid, { occurredOn: b.occurredOn, memo: b.memo, idempotencyKey: b.idempotencyKey, lines });
    reply.code(r.replayed ? 200 : 201);
    return r;
  }));

  // Reversal mirrors every line of the target. If the caller cannot see all lines (another member's private
  // side), the database's reversal check rejects the incomplete mirror.
  app.post('/v1/households/:hid/entries/:id/reverse', {
    schema: { params: { type: 'object', required: ['hid', 'id'], properties: { hid: UUID, id: UUID } },
      body: { type: 'object', additionalProperties: false, required: ['idempotencyKey'], properties: { idempotencyKey: KEY, occurredOn: { type: 'string', format: 'date' } } } },
  }, async (req, reply) => asUser(req, async (q, a) => {
    const { hid, id } = req.params as { hid: string; id: string };
    const b = req.body as { idempotencyKey: string; occurredOn?: string };
    // a converted movement is reversed as a whole: both legs, in one transaction
    const partner = await fxPartner(q, id);
    if (partner && b.idempotencyKey.length > 125) throw new ApiError(400, 'invalid_request', 'idempotency key too long for a converted movement');
    const one = async (target: string, key: string) => {
      const [t] = await q.query<{ id: string; occurred_on: string }>(`select id, occurred_on::text from journal_entries where id = $1 and household_id = $2`, [target, hid]);
      if (!t) throw new ApiError(404, 'not_found');
      const lines = await q.query<{ account_id: string; debit: string; credit: string }>(`select account_id, debit::text, credit::text from journal_lines where entry_id = $1 order by id`, [target]);
      return postEntry(q, a.userId, hid, {
        occurredOn: b.occurredOn ?? t.occurred_on, memo: 'Hủy giao dịch', idempotencyKey: key, reverses: target,
        lines: lines.map(l => ({ accountId: l.account_id, debit: safeInt(l.credit), credit: safeInt(l.debit) })),
      });
    };
    const r = await one(id, b.idempotencyKey);
    const pr = partner ? await one(partner, `fx:${b.idempotencyKey}`) : null;
    if (pr && pr.replayed !== r.replayed) throw new ApiError(409, 'conflict');
    reply.code(r.replayed ? 200 : 201);
    return pr ? { ...r, partnerId: pr.id } : r;
  }));

  // Quick input: parse only, never posts. The client confirms and then calls /transactions.
  // Category suggestion, in order: the person's own history (the latest visible entry whose memo has the same words,
  // amounts and accents ignored), then the shared keyword rules over this book's categories. Only a suggestion; the
  // person confirms the category before anything is posted. The amount always comes from the deterministic parser.
  app.post('/v1/households/:hid/quick-parse', {
    schema: { params: HID, body: { type: 'object', additionalProperties: false, required: ['text'], properties: { text: { type: 'string', minLength: 1, maxLength: 500 } } } },
  }, async req => {
    const { hid } = req.params as { hid: string };
    const text = (req.body as { text: string }).text;
    const parsed = parseVietnamese(text);
    if (!parsed) return { parsed: null };
    const type = parsed.kind === 'income' ? 'income' : 'expense';
    const local = await asUser(req, async q => {
      const key = memoKey(text);
      if (key) {
        const recent = await q.query<{ memo: string; id: string; name: string }>(
          `select e.memo, a.id, a.name from journal_entries e
             join journal_lines l on l.entry_id = e.id join accounts a on a.id = l.account_id
            where e.household_id = $1 and a.type = $2 and e.memo is not null and e.reverses_entry_id is null
              and not exists (select 1 from journal_entries r where r.reverses_entry_id = e.id)
            order by e.created_at desc limit 300`, [hid, type]);
        const hit = recent.find(r => memoKey(r.memo) === key);
        if (hit) return { done: { parsed, suggestedAccount: { id: hit.id, name: hit.name }, source: 'history' as const } };
      }
      const accounts = await q.query<{ id: string; name: string; type: string }>(
        `select id, name, type from accounts where household_id = $1 and type = $2 order by created_at`, [hid, type]);
      const s = suggestCategory(text, type, accounts);
      if (s) return { done: { parsed, suggestedAccount: { id: s.account.id, name: s.account.name }, source: 'rules' as const } };
      // AI is asked only with consent and allowance; the take is committed before the call (it counts attempts)
      if (!categorizer || accounts.length === 0) return { accounts, ai: false };
      const [t] = await q.query<{ ok: boolean }>('select ai_assist_take(case when me_is_plus() then $2::int else $1::int end) ok', [AI_FREE_MONTHLY, AI_PLUS_MONTHLY]);
      return { accounts, ai: t?.ok === true };
    });
    if ('done' in local) return local.done;
    if (local.ai && categorizer) {
      // outside the transaction: no database connection is held while the model answers
      const id = await categorizer.pick(scrubForAi(text), type, local.accounts.map(a => ({ id: a.id, name: a.name })));
      const acct = id ? local.accounts.find(a => a.id === id) : undefined;
      if (acct) return { parsed, suggestedAccount: { id: acct.id, name: acct.name }, source: 'ai' };
    }
    return { parsed, suggestedAccount: null, source: null };
  });

  // CSV import: preview (default) or commit. Each row gets a deterministic idempotency key, so importing the
  // same statement twice posts nothing new. Commit is all-or-nothing.
  app.post('/v1/households/:hid/imports/csv', {
    bodyLimit: 600_000,
    schema: { params: HID, body: { type: 'object', additionalProperties: false, required: ['accountId', 'expenseAccountId', 'incomeAccountId', 'csv'], properties: {
      accountId: UUID, expenseAccountId: UUID, incomeAccountId: UUID, csv: { type: 'string', minLength: 1, maxLength: 512_000 }, commit: { type: 'boolean' } } } },
  }, async req => asUser(req, async (q, a) => {
    const { hid } = req.params as { hid: string };
    const b = req.body as { accountId: string; expenseAccountId: string; incomeAccountId: string; csv: string; commit?: boolean };
    let parsed;
    try { parsed = readStatement(b.csv); } catch (e) { if (e instanceof CsvFormatError) throw new ApiError(400, 'invalid_csv', e.message); throw e; }
    const base = await visibleAccounts(q, hid, [b.accountId, b.expenseAccountId, b.incomeAccountId]);
    const money = base.get(b.accountId)!, exp = base.get(b.expenseAccountId)!, inc = base.get(b.incomeAccountId)!;
    if (exp.type !== 'expense' || inc.type !== 'income') throw new ApiError(422, 'invalid_account');
    const cats = await q.query<{ id: string; name: string; type: string; currency: string; visibility: string }>(
      `select id, name, type, currency, visibility from accounts where household_id = $1 and type in ('income','expense')`, [hid]);
    const byName = (name: string | null, type: string) => name ? cats.find(c => c.type === type && c.name.toLowerCase() === name.toLowerCase()) : undefined;
    const seen = new Map<string, number>();
    const rows = parsed.rows.map(r => {
      const sig = `${hid}|${b.accountId}|${r.date}|${r.amount}|${r.description}`;
      const n = (seen.get(sig) ?? 0) + 1; seen.set(sig, n);                 // identical rows in one file stay distinct
      const key = 'csv:' + createHash('sha256').update(`${sig}|${n}`).digest('base64url').slice(0, 32);
      const kind = r.amount < 0 ? 'expense' : 'income';
      const other = (kind === 'expense' ? byName(r.category, 'expense') ?? exp : byName(r.category, 'income') ?? inc) as typeof exp;
      return { ...r, kind, amount: Math.abs(r.amount), accountId: other.id, key, other };
    });
    const existing = new Set((await q.query<{ idempotency_key: string }>(
      `select idempotency_key from journal_entries where household_id = $1 and idempotency_key = any($2::text[])`, [hid, rows.map(r => r.key)])).map(r => r.idempotency_key));
    const out = rows.map(r => ({ line: r.line, date: r.date, kind: r.kind, amount: r.amount, description: r.description, accountId: r.accountId, duplicate: existing.has(r.key) }));
    if (!b.commit) return { preview: out, errors: parsed.errors, committed: 0 };
    if (parsed.errors.length) throw new ApiError(422, 'invalid_csv', 'fix the listed rows before committing');
    let committed = 0;
    for (const r of rows) {
      if (existing.has(r.key)) continue;
      const res = await postEntry(q, a.userId, hid, { occurredOn: r.date, memo: r.description || null, idempotencyKey: r.key, lines: linesFor(r.kind, r.amount, { money, other: r.other }) });
      if (!res.replayed) committed++;
    }
    return { preview: out, errors: [], committed };
  }));

  // Tổng quan for one month: income/expense by category, net worth, budgets vs spent, goals progress.
  // Only lines visible to the caller count (RLS); another member's private side never appears.
  app.get('/v1/households/:hid/summary', {
    schema: { params: HID, querystring: { type: 'object', additionalProperties: false, required: ['month'], properties: { month: { type: 'string', pattern: '^\\d{4}-\\d{2}$' } } } },
  }, async req => asUser(req, async q => {
    const { hid } = req.params as { hid: string };
    const month = (req.query as { month: string }).month;
    const [from, to] = monthRange(month);
    const flows = await q.query<{ id: string; name: string; type: string; amount: string }>(`
      select a.id, a.name, a.type,
        (case when a.type = 'expense' then coalesce(sum(l.debit) - sum(l.credit), 0) else coalesce(sum(l.credit) - sum(l.debit), 0) end)::text amount
      from accounts a
      join journal_lines l on l.account_id = a.id
      join journal_entries e on e.id = l.entry_id
      where a.household_id = $1 and a.type in ('income','expense') and e.occurred_on >= $2 and e.occurred_on < $3
      group by a.id, a.name, a.type order by a.type, a.name`, [hid, from, to]);
    const balances = await q.query<{ id: string; name: string; type: string; currency: string; balance: string }>(`
      select a.id, a.name, a.type, a.currency,
        (case when a.type = 'asset' then coalesce(sum(l.debit) - sum(l.credit), 0) else coalesce(sum(l.credit) - sum(l.debit), 0) end)::text balance
      from accounts a left join journal_lines l on l.account_id = a.id
      where a.household_id = $1 and a.type in ('asset','liability') group by a.id, a.name, a.type, a.currency order by a.type, a.name`, [hid]);
    const budgets = await q.query<{ id: string; account_id: string; limit_minor: string }>(`select id, account_id, limit_minor::text from budgets where household_id = $1 and month = $2`, [hid, from]);
    const goals = await q.query<{ id: string; name: string; target_minor: string; due_on: string | null; account_id: string | null }>(
      `select id, name, target_minor::text, due_on::text, account_id from goals where household_id = $1 and closed_at is null order by created_at`, [hid]);
    const cat = flows.map(f => ({ accountId: f.id, name: f.name, type: f.type, amount: safeInt(f.amount) }));
    const income = cat.filter(c => c.type === 'income').reduce((s, c) => s + c.amount, 0);
    const expense = cat.filter(c => c.type === 'expense').reduce((s, c) => s + c.amount, 0);
    // foreign wallets count at the latest known rate; one with no rate yet is listed but left out of the totals
    const bal = await valuedBalances(q, hid, balances.map(b => ({ id: b.id, name: b.name, type: b.type, currency: b.currency, balance: safeInt(b.balance) })));
    const assets = bal.filter(b => b.type === 'asset').reduce((s, b) => s + (b.balance ?? 0), 0);
    const liabilities = bal.filter(b => b.type === 'liability').reduce((s, b) => s + (b.balance ?? 0), 0);
    for (const v of [income, expense, assets, liabilities, assets - liabilities, income - expense]) if (!Number.isSafeInteger(v)) throw new ApiError(422, 'invariant_violation', 'amount exceeds safe range');
    return {
      month, income, expense, net: income - expense, categories: cat,
      netWorth: { assets, liabilities, net: assets - liabilities, accounts: bal },
      budgets: budgets.map(b => { const spent = cat.find(c => c.accountId === b.account_id)?.amount ?? 0, limit = safeInt(b.limit_minor); return { id: b.id, accountId: b.account_id, limit, spent, remaining: limit - spent, over: spent > limit }; }),
      goals: goals.map(g => { const saved = g.account_id ? bal.find(b => b.accountId === g.account_id)?.balance ?? 0 : 0, target = safeInt(g.target_minor);
        return { id: g.id, name: g.name, target, saved, dueOn: g.due_on, percent: Math.min(100, Math.floor(Math.max(0, saved) * 100 / target)) }; }),
    };
  }));

  // Calendar: income and expense per day of one month, and the month's entries (newest first). Amounts are summed
  // in SQL per category account, the same rule as the summary (expense = debit − credit, income = credit − debit).
  app.get('/v1/households/:hid/calendar', {
    schema: { params: HID, querystring: { type: 'object', additionalProperties: false, required: ['month'], properties: { month: { type: 'string', pattern: '^\\d{4}-\\d{2}$' } } } },
  }, async req => asUser(req, async q => {
    const { hid } = req.params as { hid: string };
    const month = (req.query as { month: string }).month;
    const [from, to] = monthRange(month);
    await memberOr404(q, hid);
    const days = await q.query<{ d: string; income: string; expense: string }>(`
      select e.occurred_on::text d,
        coalesce(sum(case when a.type = 'income' then l.credit - l.debit end), 0)::text income,
        coalesce(sum(case when a.type = 'expense' then l.debit - l.credit end), 0)::text expense
      from journal_entries e join journal_lines l on l.entry_id = e.id join accounts a on a.id = l.account_id
      where e.household_id = $1 and e.occurred_on >= $2 and e.occurred_on < $3 and a.type in ('income','expense')
      group by e.occurred_on order by e.occurred_on`, [hid, from, to]);
    const fetched = await q.query<{ id: string }>(`select id, occurred_on::text occurred_on, memo, visibility, reverses_entry_id from journal_entries
      where household_id = $1 and occurred_on >= $2 and occurred_on < $3 order by occurred_on desc, created_at desc limit 501`, [hid, from, to]);
    const entries = fetched.slice(0, 500);
    const lines = entries.length ? await q.query<{ entry_id: string; account_id: string; debit: string; credit: string }>(
      `select entry_id, account_id, debit::text, credit::text from journal_lines where entry_id = any($1::uuid[]) order by id`, [entries.map(x => x.id)]) : [];
    const out = days.map(r => ({ date: r.d, income: safeInt(r.income), expense: safeInt(r.expense) }));
    const income = out.reduce((s, r) => s + r.income, 0), expense = out.reduce((s, r) => s + r.expense, 0);
    if (!Number.isSafeInteger(income) || !Number.isSafeInteger(expense)) throw new ApiError(422, 'invariant_violation', 'amount exceeds safe range');
    const fx = await fxFor(q, entries as { id: string; reverses_entry_id: string | null }[]);
    return {
      month, income, expense, net: income - expense, days: out, truncated: fetched.length > 500,
      entries: entries.map(x => ({ ...x, fx: fx.get(x.id) ?? null, lines: lines.filter(l => l.entry_id === x.id).map(l => ({ account_id: l.account_id, debit: safeInt(l.debit), credit: safeInt(l.credit) })) })),
    };
  }));

  // Year report: income and expense per month, and each category's total and month-by-month amounts.
  app.get('/v1/households/:hid/report', {
    schema: { params: HID, querystring: { type: 'object', additionalProperties: false, required: ['year'], properties: { year: { type: 'integer', minimum: 2000, maximum: 2100 } } } },
  }, async req => asUser(req, async q => {
    const { hid } = req.params as { hid: string };
    const year = (req.query as { year: number }).year;
    await memberOr404(q, hid);
    const rows = await q.query<{ id: string; name: string; type: string; m: number; amount: string }>(`
      select a.id, a.name, a.type, extract(month from e.occurred_on)::int m,
        (case when a.type = 'expense' then sum(l.debit) - sum(l.credit) else sum(l.credit) - sum(l.debit) end)::text amount
      from accounts a join journal_lines l on l.account_id = a.id join journal_entries e on e.id = l.entry_id
      where a.household_id = $1 and a.type in ('income','expense') and e.occurred_on >= $2 and e.occurred_on < $3
      group by a.id, a.name, a.type, m order by a.type, a.name, m`, [hid, `${year}-01-01`, `${year + 1}-01-01`]);
    const cats = new Map<string, { accountId: string; name: string; type: string; total: number; byMonth: number[] }>();
    const months = Array.from({ length: 12 }, (_, i) => ({ month: `${year}-${String(i + 1).padStart(2, '0')}`, income: 0, expense: 0 }));
    for (const r of rows) {
      const c = cats.get(r.id) ?? { accountId: r.id, name: r.name, type: r.type, total: 0, byMonth: Array(12).fill(0) };
      const v = safeInt(r.amount);
      c.byMonth[r.m - 1] = v; c.total += v; cats.set(r.id, c);
      if (r.type === 'income') months[r.m - 1]!.income += v; else months[r.m - 1]!.expense += v;
    }
    const all = [...cats.values()];
    for (const v of [...all.map(c => c.total), ...months.flatMap(m => [m.income, m.expense])]) if (!Number.isSafeInteger(v)) throw new ApiError(422, 'invariant_violation', 'amount exceeds safe range');
    return { year, months, categories: all.sort((a, b) => b.total - a.total) };
  }));
}
