// Backstop for the outbox: Vercel Cron calls this every minute with Authorization: Bearer $CRON_SECRET.
import { timingSafeEqual } from 'node:crypto';
import { drainMail, embedded } from '../../../lib/server/api.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function authorised(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) return false;
  const got = Buffer.from(req.headers.get('authorization') ?? ''), want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function GET(req: Request) {
  if (!embedded() || !authorised(req)) return Response.json({ error: 'not_found' }, { status: 404 });
  try { return Response.json(await drainMail()); }
  catch (e) { console.error('cron mail failed:', (e as Error).message); return Response.json({ error: 'unavailable' }, { status: 503 }); }
}
