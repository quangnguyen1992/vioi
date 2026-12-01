// Admin console for job applications (0015): list, read, change status/note, delete, re-queue a failed CRM sync.
// Roles owner and support; the database functions check the role again and audit without personal data.
// A status change queues the 'apply-update' mail to the applicant in the same transaction ('new' sends nothing).
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Database, Q } from '../db.ts';
import { ApiError } from '../errors.ts';
import { adminAuth } from './admin.ts';
import { enqueueEmail } from '../email/queue.ts';

const UUID = { type: 'string', format: 'uuid' } as const;
const ID_PARAMS = { type: 'object', required: ['id'], properties: { id: UUID } } as const;
export const APPLICATION_STATUSES = ['new', 'screening', 'interview', 'offer', 'hired', 'rejected', 'withdrawn'] as const;
const ROLES = ['owner', 'support'];
const CURSOR = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z)~([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v === null || v === undefined ? null : String(v));

export function applicationRoutes(app: FastifyInstance, { db }: { db: Database }) {
  const requireAdmin = adminAuth(db);
  const asAdmin = async <T>(req: FastifyRequest, fn: (q: Q, tokenHash: Buffer) => Promise<T>) => {
    const a = await requireAdmin(req);
    if (!ROLES.includes(a.role)) throw new ApiError(403, 'forbidden');
    return db.tx(null, q => fn(q, a.tokenHash));
  };
  const id = (req: FastifyRequest) => (req.params as { id: string }).id;

  app.get('/v1/admin/applications', {
    schema: { querystring: { type: 'object', additionalProperties: false, properties: {
      status: { enum: [...APPLICATION_STATUSES] }, job: { type: 'string', maxLength: 60, pattern: '^[a-z0-9-]+$' },
      limit: { type: 'integer', minimum: 1, maximum: 100 }, before: { type: 'string', maxLength: 80 } } } },
  }, async req => {
    const qs = req.query as { status?: string; job?: string; limit?: number; before?: string };
    const cur = qs.before === undefined ? null : CURSOR.exec(qs.before);
    if (qs.before !== undefined && !cur) throw new ApiError(400, 'invalid_request');
    const limit = qs.limit ?? 50;
    const rows = await asAdmin(req, (q, h) => q.query<any>('select * from admin_job_applications_list($1,$2,$3,$4,$5,$6)',
      [h, qs.status ?? null, qs.job ?? null, limit, cur ? cur[1] : null, cur ? cur[2] : null]));
    return {
      applications: rows.map(r => ({ id: r.id, ref: r.ref, job: r.job_slug, jobTitle: r.job_title, name: r.name, email: r.email,
        status: r.status, crm: r.crm_state, followedUp: r.followup_at !== null, createdAt: iso(r.created_at) })),
      nextBefore: rows.length === limit ? rows[rows.length - 1].cursor : null,
    };
  });

  app.get('/v1/admin/applications/:id', { schema: { params: ID_PARAMS } }, async req => {
    const [r] = await asAdmin(req, (q, h) => q.query<any>('select * from admin_job_application_get($1,$2)', [h, id(req)]));
    if (!r) throw new ApiError(404, 'not_found');
    return { application: {
      id: r.id, ref: r.ref, job: r.job_slug, jobTitle: r.job_title, name: r.name, email: r.email, phone: r.phone, cvUrl: r.cv_url, note: r.note,
      locale: r.locale, consentVersion: r.consent_version, consentedAt: iso(r.consented_at), status: r.status, adminNote: r.admin_note,
      followupAt: iso(r.followup_at), crm: { state: r.crm_state, attempts: r.crm_attempts, ref: r.crm_ref, error: r.crm_error, syncedAt: iso(r.crm_synced_at) },
      createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
    } };
  });

  app.patch('/v1/admin/applications/:id', {
    schema: { params: ID_PARAMS, body: { type: 'object', additionalProperties: false, minProperties: 1, properties: {
      status: { enum: [...APPLICATION_STATUSES] }, adminNote: { type: 'string', maxLength: 4000 }, notify: { type: 'boolean' } } } },
  }, async req => {
    const b = req.body as { status?: string; adminNote?: string; notify?: boolean };
    if (b.status === undefined && b.adminNote === undefined) throw new ApiError(400, 'invalid_request');
    const out = await asAdmin(req, async (q, h) => {
      const [r] = await q.query<{ ref: string; name: string; email: string; job_title: string; status: string; changed: boolean }>(
        'select * from admin_job_application_update($1,$2,$3,$4)', [h, id(req), b.status ?? null, b.adminNote ?? null]);
      if (!r) return null;
      let mailed = false;
      // the applicant hears about every real change except back to 'new'; the admin may hold the mail with notify: false
      if (r.changed && r.status !== 'new' && b.notify !== false) {
        await enqueueEmail(q, { to: r.email, template: 'apply-update', key: `apply:${r.ref}:status:${r.status}:${Date.now()}`,   // a status may come back later (screening again): mail it again
          vars: { name: r.name.slice(0, 60).trim(), ref: r.ref, job: r.job_title, status: r.status } });
        mailed = true;
      }
      return { status: r.status, changed: r.changed, mailed };
    });
    if (!out) throw new ApiError(404, 'not_found');
    return out;
  });

  app.delete('/v1/admin/applications/:id', { schema: { params: ID_PARAMS } }, async req => {
    const ok = await asAdmin(req, async (q, h) => (await q.query<{ d: boolean }>('select admin_job_application_delete($1,$2) d', [h, id(req)]))[0]!.d);
    if (!ok) throw new ApiError(404, 'not_found');
    return { deleted: true };
  });

  app.post('/v1/admin/applications/:id/resync', { schema: { params: ID_PARAMS } }, async req => {
    const ok = await asAdmin(req, async (q, h) => (await q.query<{ d: boolean }>('select admin_job_application_resync($1,$2) d', [h, id(req)]))[0]!.d);
    if (!ok) throw new ApiError(409, 'not_failed');
    return { queued: true };
  });
}
