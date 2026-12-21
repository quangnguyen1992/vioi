// /v1/* on Vercel: forwards the request to the embedded Fastify API (lib/server/api.ts). Locally, without
// VIOI_EMBEDDED_API, next.config rewrites /v1 to the standalone API before this route is consulted.
import { after } from 'next/server';
import { api, drainMail, embedded } from '../../../lib/server/api.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

// Hop-by-hop and platform headers that must not reach Fastify or go back to the client.
const DROP_IN = new Set(['host', 'connection', 'content-length', 'transfer-encoding', 'x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto', 'x-real-ip', 'forwarded']);
const DROP_OUT = new Set(['connection', 'transfer-encoding', 'keep-alive', 'content-length']);

/** Client IP from Vercel's edge (it overwrites any client-sent value), used only for rate limiting. */
function clientIp(req: Request) {
  const v = req.headers.get('x-vercel-forwarded-for') ?? req.headers.get('x-real-ip') ?? '';
  const ip = v.split(',')[0]!.trim();
  return /^[0-9a-fA-F:.]{2,45}$/.test(ip) ? ip : '0.0.0.0';
}

async function handle(req: Request): Promise<Response> {
  if (!embedded()) return Response.json({ error: 'not_found' }, { status: 404 });
  let rt;
  try { rt = await api(); }
  catch (e) { console.error('api start failed:', (e as Error).message); return Response.json({ error: 'unavailable' }, { status: 503 }); }
  const url = new URL(req.url);
  const headers: Record<string, string> = {};
  req.headers.forEach((v, k) => { if (!DROP_IN.has(k)) headers[k] = v; });
  const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.from(await req.arrayBuffer());
  const res = await rt.app.inject({ method: req.method as 'GET', url: url.pathname + url.search, headers, payload: body, remoteAddress: clientIp(req) });
  const out = new Headers();
  for (const [k, v] of Object.entries(res.headers)) {
    if (DROP_OUT.has(k) || v === undefined) continue;
    for (const one of Array.isArray(v) ? v : [String(v)]) out.append(k, one);
  }
  // a sign-in request queues a code, an application its confirmation: send now instead of waiting for the cron
  if (req.method === 'POST' && (url.pathname === '/v1/auth/email/start' || url.pathname === '/v1/admin/auth/start' || url.pathname === '/v1/site/apply')) {
    after(() => drainMail().then(r => { if (r.failed) console.error(`mail: ${r.failed} failed`); }).catch(e => console.error('mail drain failed:', (e as Error).message)));
  }
  return new Response(res.statusCode === 204 || req.method === 'HEAD' ? null : new Uint8Array(res.rawPayload), { status: res.statusCode, headers: out });
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE, handle as HEAD };
