// Admin tools (M5 backend slice): form-submission support inbox, user-granted time-limited support access, business P&L.
// Authorization lives in the database (0006): every admin function takes the session token hash and checks the role
// itself and audits; the role checks here only fail early. The runtime role has no table access to any of this.
//   site submissions + user overview: owner, support     business P&L: owner, finance
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Database } from '../db.ts';
import type { AsUser } from '../app.ts';
import { ApiError } from '../errors.ts';
import { adminAuth } from './admin.ts';
import { CATEGORIES, MAX_MONTHS, buildReport, monthsBetween, parsePnlCsv, reportCsv } from '../pnl.ts';

const UUID = { type: 'string', format: 'uuid' } as const;
const PERIOD = '^(20[0-9]{2}|2100)-(0[1-9]|1[0-2])$';
const SUPPORT_ROLES = ['owner', 'support'], FINANCE_ROLES = ['owner', 'finance'];
const CURSOR = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z)~([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
const day = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : v === null || v === undefined ? null : String(v).slice(0, 10));
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v === null || v === undefined ? null : String(v));

export function adminToolsRoutes(app: FastifyInstance, d: { db: Database; asUser: AsUser }) {
  const { db, asUser } = d;
  const requireAdmin = adminAuth(db);
  const roleGate = (role: string, allowed: string[]) => { if (!allowed.includes(role)) throw new ApiError(403, 'forbidden'); };
  const asAdmin = async <T>(req: FastifyRequest, allowed: string[], fn: (q: Parameters<Parameters<Database['tx']>[1]>[0], tokenHash: Buffer) => Promise<T>) => {
    const a = await requireAdmin(req);
    roleGate(a.role, allowed);
    return db.tx(null, q => fn(q, a.tokenHash));
  };

  // ---------- 1. form submissions (support tool) ----------
  app.get('/v1/admin/site-submissions', {
    schema: { querystring: { type: 'object', additionalProperties: false, properties: {
      kind: { enum: ['waitlist', 'contact'] }, limit: { type: 'integer', minimum: 1, maximum: 100 }, before: { type: 'string', maxLength: 80 } } } },
  }, async req => {
    const qs = req.query as { kind?: string; limit?: number; before?: string };
    const cur = qs.before === undefined ? null : CURSOR.exec(qs.before);
    if (qs.before !== undefined && !cur) throw new ApiError(400, 'invalid_request');
    const limit = qs.limit ?? 50;
    const rows = await asAdmin(req, SUPPORT_ROLES, (q, h) => q.query<any>('select * from admin_site_submissions_list($1,$2,$3,$4,$5)',
      [h, qs.kind ?? null, limit, cur ? cur[1] : null, cur ? cur[2] : null]));
    return {
      submissions: rows.map(r => ({ id: r.id, kind: r.kind, email: r.email, name: r.name, topic: r.topic, message: r.message, locale: r.locale,
        consentedAt: iso(r.consented_at), createdAt: iso(r.created_at) })),
      nextBefore: rows.length === limit ? rows[rows.length - 1].cursor : null,
    };
  });

  app.delete('/v1/admin/site-submissions/:id', { schema: { params: { type: 'object', required: ['id'], properties: { id: UUID } } } }, async req => {
    const ok = await asAdmin(req, SUPPORT_ROLES, async (q, h) => (await q.query<{ d: boolean }>('select admin_site_submission_delete($1,$2) d', [h, (req.params as { id: string }).id]))[0]!.d);
    if (!ok) throw new ApiError(404, 'not_found');
    return { deleted: true };
  });

  // ---------- 2. support grants: the signed-in user grants access to their own data ----------
  app.post('/v1/me/support-grants', {
    schema: { body: { type: 'object', additionalProperties: false, required: ['minutes'], properties: {
      minutes: { type: 'integer', minimum: 15, maximum: 1440 }, note: { type: 'string', maxLength: 200 } } } },
  }, async (req, reply) => asUser(req, async q => {
    const b = req.body as { minutes: number; note?: string };
    const [r] = await q.query<{ id: string }>('select me_support_grant_create($1,$2) id', [b.minutes, b.note ?? null]);
    reply.code(201);
    return { id: r!.id, minutes: b.minutes };
  }));

  app.get('/v1/me/support-grants', async req => asUser(req, async q => {
    const rows = await q.query<any>('select * from me_support_grants_list()');
    return { grants: rows.map(r => ({ id: r.id, note: r.note, createdAt: iso(r.created_at), expiresAt: iso(r.expires_at), revokedAt: iso(r.revoked_at), active: r.active })) };
  }));

  app.delete('/v1/me/support-grants/:id', { schema: { params: { type: 'object', required: ['id'], properties: { id: UUID } } } }, async req => asUser(req, async q => {
    const [r] = await q.query<{ r: boolean }>('select me_support_grant_revoke($1) r', [(req.params as { id: string }).id]);
    if (!r?.r) throw new ApiError(404, 'not_found');   // unknown, already revoked, or someone else's: indistinguishable
    return { revoked: true };
  }));

  app.get('/v1/admin/users/:userId/overview', { schema: { params: { type: 'object', required: ['userId'], properties: { userId: UUID } } } }, async req => {
    const [o] = await asAdmin(req, SUPPORT_ROLES, (q, h) => q.query<any>('select * from admin_user_overview($1,$2)', [h, (req.params as { userId: string }).userId]));
    if (!o) throw new ApiError(403, 'no_grant');
    return { userId: o.user_id, grantId: o.grant_id, grantExpiresAt: iso(o.grant_expires_at), households: o.households,
      accountCount: Number(o.account_count), entryCount: Number(o.entry_count), lastActivityOn: day(o.last_activity_on) };
  });

  // ---------- 3. business P&L ----------
  app.post('/v1/admin/pnl/lines', {
    schema: { body: { type: 'object', additionalProperties: false, required: ['period', 'category', 'amount', 'basis', 'kind'], properties: {
      period: { type: 'string', pattern: PERIOD }, category: { enum: [...CATEGORIES] },
      amount: { type: 'integer', minimum: 0, maximum: Number.MAX_SAFE_INTEGER }, basis: { enum: ['cash', 'accrual'] },
      kind: { enum: ['actual', 'forecast'] }, note: { type: 'string', maxLength: 500 } } } },
  }, async (req, reply) => {
    const b = req.body as { period: string; category: string; amount: number; basis: string; kind: string; note?: string };
    const id = await asAdmin(req, FINANCE_ROLES, async (q, h) => (await q.query<{ id: string }>('select admin_pnl_line_add($1,$2,$3,$4,$5,$6,$7) id',
      [h, b.period, b.category, String(b.amount), b.basis, b.kind, b.note ?? null]))[0]!.id);
    reply.code(201);
    return { id };
  });

  app.post('/v1/admin/pnl/import', {
    schema: { body: { type: 'object', additionalProperties: false, required: ['filename', 'csv'], properties: {
      filename: { type: 'string', pattern: '^[A-Za-z0-9._ -]{1,100}$' }, csv: { type: 'string', minLength: 1, maxLength: 600_000 } } } },
  }, async (req, reply) => {
    const a = await requireAdmin(req);
    roleGate(a.role, FINANCE_ROLES);
    const b = req.body as { filename: string; csv: string };
    const parsed = parsePnlCsv(b.csv);
    if ('errors' in parsed) { reply.code(422); return { error: 'invalid_csv', errors: parsed.errors }; }
    // one database call = one transaction: any bad row rolls back the whole file
    const [r] = await db.tx(null, q => q.query<{ inserted: number; skipped: number }>('select * from admin_pnl_import($1,$2,$3)',
      [a.tokenHash, b.filename, JSON.stringify(parsed.rows)]));
    return { inserted: Number(r!.inserted), skipped: Number(r!.skipped) };
  });

  const reportQuery = { type: 'object', additionalProperties: false, required: ['from', 'to', 'basis'], properties: {
    from: { type: 'string', pattern: PERIOD }, to: { type: 'string', pattern: PERIOD }, basis: { enum: ['cash', 'accrual'] } } } as const;
  const report = async (req: FastifyRequest, exportCsv: boolean) => {
    const { from, to, basis } = req.query as { from: string; to: string; basis: string };
    if (from > to || monthsBetween(from, to).length > MAX_MONTHS) throw new ApiError(400, 'invalid_request');
    const agg = await asAdmin(req, FINANCE_ROLES, (q, h) => q.query<{ month: string; category: string; kind: string; total: string }>(
      'select * from admin_pnl_report($1,$2,$3,$4,$5)', [h, from, to, basis, exportCsv]));
    return buildReport(from, to, basis, agg);
  };
  app.get('/v1/admin/pnl', { schema: { querystring: reportQuery } }, async req => report(req, false));
  app.get('/v1/admin/pnl/export.csv', { schema: { querystring: reportQuery } }, async (req, reply) => {
    const r = await report(req, true);
    reply.header('content-type', 'text/csv; charset=utf-8');
    reply.header('content-disposition', `attachment; filename="pnl-${r.from}-${r.to}-${r.basis}.csv"`);
    return reportCsv(r);
  });
}
