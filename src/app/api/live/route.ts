import { rpc } from '@/lib/db/repo';
import { currentStaff } from '@/server/session';

// The staff portal's live stamp (kit/live): one short hash of the topic versions. Staff only. The Visitors page also asks for the
// visits (?on=visitors): a visit changes nothing on the other pages.
export async function GET(req: Request): Promise<Response> {
  if (!(await currentStaff())) return new Response('Not found', { status: 404 });
  const [state, visits] = await Promise.all([rpc<string>('live_state'), new URL(req.url).searchParams.get('on') === 'visitors' ? rpc<number>('live_visitors') : null]);
  return Response.json({ state: visits === null ? state : `${state}:${visits}` }, { headers: { 'cache-control': 'no-store' } });
}
