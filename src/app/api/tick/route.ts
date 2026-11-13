import { timingSafeEqual } from 'node:crypto';
import { tick } from '@almash/kit/platform';
import { env } from '@/server/env';
import { JOBS } from '@/server/jobs';

// The one job endpoint. The server's scheduler calls it every minute with the shared secret; without one it is closed.
export async function POST(req: Request): Promise<Response> {
  const secret = env('TICK_SECRET');
  const got = Buffer.from(req.headers.get('authorization') ?? ''), want = Buffer.from(`Bearer ${secret ?? ''}`);
  if (!secret || got.length !== want.length || !timingSafeEqual(got, want)) return new Response('Not found', { status: 404 });
  return Response.json({ ran: await tick(JOBS, new Date(), -300) }, { headers: { 'cache-control': 'no-store' } });
}
