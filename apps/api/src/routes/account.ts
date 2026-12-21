// M6 self-service data rights: consents, export, account deletion. All the logic and authorisation live in the
// database (0007: caller = app_user_id(), no user id is ever a parameter); this file only shapes requests, sets the
// download headers and clears the cookie after deletion. Cookie sessions need the CSRF header on POST (app.ts).
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Auth, AsUser, RateCheck } from '../app.ts';

const VERSION = '^[A-Za-z0-9._-]{1,40}$';
type Row = { kind: string; version: string | null; granted: boolean; at: Date | string | null; source: string | null; recorded: boolean };
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v === null || v === undefined ? null : String(v));
const shape = (r: Row) => ({ kind: r.kind, version: r.version, granted: r.granted, at: iso(r.at), source: r.source, recorded: r.recorded });

export function accountRoutes(app: FastifyInstance, d: { asUser: AsUser; requireUser: (req: FastifyRequest) => Auth; dbRate: (c: RateCheck[]) => Promise<void>; now: () => number; clearCookie: () => string }) {
  const { asUser, requireUser } = d;

  app.get('/v1/me/consents', async req => asUser(req, async q => ({ consents: (await q.query<Row>('select * from me_consents()')).map(shape) })));

  app.post('/v1/me/consents', {
    schema: { body: { type: 'object', additionalProperties: false, required: ['kind', 'version', 'granted'], properties: {
      kind: { enum: ['terms', 'privacy', 'marketing_email', 'ai_assist'] }, version: { type: 'string', pattern: VERSION }, granted: { type: 'boolean' } } } },
  }, async req => asUser(req, async (q, a) => {
    const b = req.body as { kind: string; version: string; granted: boolean };
    await q.query('select me_consent_record($1,$2,$3,$4)', [b.kind, b.version, b.granted, a.via === 'cookie' ? 'web' : 'app']);
    return { consents: (await q.query<Row>('select * from me_consents()')).map(shape) };
  }));

  app.get('/v1/me/export', async (req, reply) => {
    await d.dbRate([['me.export.user', requireUser(req).userId]]);
    const doc = await asUser(req, async q => (await q.query<{ j: unknown }>('select me_export() j'))[0]!.j);
    const day = new Date(d.now()).toISOString().slice(0, 10);
    reply.header('content-disposition', `attachment; filename="vioi-export-${day}.json"`);
    reply.header('content-type', 'application/json; charset=utf-8');
    return typeof doc === 'string' ? doc : JSON.stringify(doc);
  });

  app.post('/v1/me/delete', {
    schema: { body: { type: 'object', additionalProperties: false, required: ['confirmEmail'], properties: { confirmEmail: { type: 'string', minLength: 3, maxLength: 254 } } } },
  }, async (req, reply) => {
    await d.dbRate([['me.delete.user', requireUser(req).userId]]);
    const out = await asUser(req, async (q, a) => (await q.query<{ r: { householdsDeleted: number; householdsLeft: number } }>(
      'select me_account_delete($1,$2) r', [(req.body as { confirmEmail: string }).confirmEmail, a.sessionId]))[0]!.r);
    reply.header('set-cookie', d.clearCookie());
    return { deleted: true, ...out };
  });
}
