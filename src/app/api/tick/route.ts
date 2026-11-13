import { timingSafeEqual } from 'node:crypto';
import { tick } from '@almash/kit/platform';
import { rpc } from '@/lib/db/repo';
import { env } from '@/server/env';
import { JOBS } from '@/server/jobs';

// The one job endpoint. The server's scheduler calls it every minute with the shared secret; without one it is closed.
export async function POST(req: Request): Promise<Response> {
  const secret = env('TICK_SECRET');
  const got = Buffer.from(req.headers.get('authorization') ?? ''), want = Buffer.from(`Bearer ${secret ?? ''}`);
  if (!secret || got.length !== want.length || !timingSafeEqual(got, want)) return new Response('Not found', { status: 404 });
  // ?job=<name> runs that one job now (an operator or a test); with no name, the jobs due this minute run
  const only = new URL(req.url).searchParams.get('job');
  const ran = await tick(only ? JOBS.filter((j) => j.name === only).map((j) => ({ ...j, every: 1 })) : JOBS, new Date(), -300);
  // each job's result is kept (Admin, Site health); three failures in a row raise an alert
  await rpc('job_results', { p: ran.map((j) => ({ name: j.name, ok: j.ok, error: j.error ?? null })) }).catch(() => console.error('tick: results could not be stored'));
  return Response.json({ ran }, { headers: { 'cache-control': 'no-store' } });
}
