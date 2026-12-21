// M3 households: create family/group households, members (by display name, never email), single-use invite
// links, roles and leaving. All membership changes go through the security-definer functions in 0004; this
// file only shapes requests. Invite tokens are 256-bit, returned once, stored as SHA-256.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Auth, AsUser, RateCheck } from '../app.ts';
import { newToken, sha256 } from '../crypto.ts';
import { ApiError } from '../errors.ts';

const UUID = { type: 'string', format: 'uuid' } as const;
const HID = { type: 'object', required: ['hid'], properties: { hid: UUID } } as const;
const NAME = { type: 'string', minLength: 1, maxLength: 80, pattern: '\\S' } as const;
const TOKEN = { type: 'string', pattern: '^[A-Za-z0-9_-]{43}$' } as const;

export function householdRoutes(app: FastifyInstance, { asUser, dbRate, requireUser }: { asUser: AsUser; dbRate: (c: RateCheck[]) => Promise<void>; requireUser: (req: FastifyRequest) => Auth }) {
  app.post('/v1/households', {
    schema: { body: { type: 'object', additionalProperties: false, required: ['name', 'kind'], properties: { name: NAME, kind: { enum: ['family', 'group'] } } } },
  }, async (req, reply) => asUser(req, async q => {
    const b = req.body as { name: string; kind: string };
    const [r] = await q.query<{ id: string }>('select household_create($1, $2) id', [b.name.trim(), b.kind]);
    reply.code(201);
    return { id: r!.id };
  }));

  app.put('/v1/me/profile', {
    schema: { body: { type: 'object', additionalProperties: false, required: ['displayName'], properties: { displayName: { type: 'string', maxLength: 60 } } } },
  }, async req => asUser(req, async q => {
    await q.query('select profile_set_name($1)', [(req.body as { displayName: string }).displayName]);
    return { ok: true };
  }));

  app.get('/v1/households/:hid/members', { schema: { params: HID } }, async req => asUser(req, async (q, a) => {
    const rows = await q.query<{ user_id: string; role: string; display_name: string | null; joined_at: string }>(
      'select * from household_members($1)', [(req.params as { hid: string }).hid]);
    if (!rows.length) throw new ApiError(404, 'not_found');
    return { members: rows.map(r => ({ userId: r.user_id, role: r.role, displayName: r.display_name, joinedAt: r.joined_at, me: r.user_id === a.userId })) };
  }));

  app.patch('/v1/households/:hid/members/:uid', {
    schema: { params: { type: 'object', required: ['hid', 'uid'], properties: { hid: UUID, uid: UUID } },
      body: { type: 'object', additionalProperties: false, required: ['role'], properties: { role: { enum: ['owner', 'admin', 'member', 'viewer'] } } } },
  }, async req => asUser(req, async q => {
    const { hid, uid } = req.params as { hid: string; uid: string };
    const [r] = await q.query<{ ok: boolean }>('select household_member_set_role($1, $2, $3) ok', [hid, uid, (req.body as { role: string }).role]);
    if (!r?.ok) throw new ApiError(404, 'not_found');
    return { ok: true };
  }));

  app.delete('/v1/households/:hid/members/:uid', {
    schema: { params: { type: 'object', required: ['hid', 'uid'], properties: { hid: UUID, uid: UUID } } },
  }, async req => asUser(req, async q => {
    const { hid, uid } = req.params as { hid: string; uid: string };
    const [r] = await q.query<{ ok: boolean }>('select household_member_remove($1, $2) ok', [hid, uid]);
    if (!r?.ok) throw new ApiError(404, 'not_found');
    return { ok: true };
  }));

  // Leaving is open to every role, viewers included, so it does not sit under /households/:hid (whose
  // non-GET routes refuse viewers up front).
  app.delete('/v1/me/households/:household', {
    schema: { params: { type: 'object', required: ['household'], properties: { household: UUID } } },
  }, async req => asUser(req, async (q, a) => {
    const [r] = await q.query<{ ok: boolean }>('select household_member_remove($1, $2) ok', [(req.params as { household: string }).household, a.userId]);
    if (!r?.ok) throw new ApiError(404, 'not_found');
    return { ok: true };
  }));

  app.get('/v1/households/:hid/invites', { schema: { params: HID } }, async req => asUser(req, async q => {
    const rows = await q.query<{ id: string; role: string; created_at: string; expires_at: string }>(
      `select id, role, created_at, expires_at from household_invites
        where household_id = $1 and accepted_at is null and revoked_at is null and expires_at > now() order by created_at`, [(req.params as { hid: string }).hid]);
    return { invites: rows.map(r => ({ id: r.id, role: r.role, createdAt: r.created_at, expiresAt: r.expires_at })) };
  }));

  app.post('/v1/households/:hid/invites', {
    schema: { params: HID, body: { type: 'object', additionalProperties: false, required: ['role'], properties: {
      role: { enum: ['admin', 'member', 'viewer'] }, ttlHours: { type: 'integer', minimum: 1, maximum: 168 } } } },
  }, async (req, reply) => asUser(req, async q => {
    const b = req.body as { role: string; ttlHours?: number };
    const token = newToken();
    const [r] = await q.query<{ id: string }>('select household_invite_create($1, $2, $3, $4) id',
      [(req.params as { hid: string }).hid, b.role, sha256(token), (b.ttlHours ?? 72) * 3600]);
    reply.code(201);
    return { id: r!.id, token, expiresIn: (b.ttlHours ?? 72) * 3600 };
  }));

  app.delete('/v1/households/:hid/invites/:id', {
    schema: { params: { type: 'object', required: ['hid', 'id'], properties: { hid: UUID, id: UUID } } },
  }, async req => asUser(req, async q => {
    const [r] = await q.query<{ ok: boolean }>('select household_invite_revoke($1) ok', [(req.params as { id: string }).id]);
    if (!r?.ok) throw new ApiError(404, 'not_found');
    return { ok: true };
  }));

  // Unknown, expired, used and revoked tokens all answer the same 404.
  app.post('/v1/invites/accept', {
    schema: { body: { type: 'object', additionalProperties: false, required: ['token'], properties: { token: TOKEN } } },
  }, async req => { await dbRate([['invite.accept.user', requireUser(req).userId], ['invite.accept.ip', req.ip]]); return asUser(req, async q => {
    const [r] = await q.query<{ h: string | null }>('select household_invite_accept($1) h', [sha256((req.body as { token: string }).token)]);
    if (!r?.h) throw new ApiError(404, 'invalid_invite');
    return { householdId: r.h };
  }); });
}
