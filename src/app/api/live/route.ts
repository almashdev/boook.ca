import { rpc } from '@/lib/db/repo';
import { currentStaff } from '@/server/session';

// The staff portal's live stamp (kit/live): one short hash of the topic versions, and how much waits for this person. Staff
// only. The Visitors page also asks for the visits (?on=visitors): a visit changes nothing on the other pages.
export async function GET(req: Request): Promise<Response> {
  const staff = await currentStaff();
  if (!staff) return new Response('Not found', { status: 404 });
  const [state, waiting, visits] = await Promise.all([rpc<string>('live_state'), rpc<number | null>('staff_waiting', { p_staff: staff.id }).catch(() => null), new URL(req.url).searchParams.get('on') === 'visitors' ? rpc<number>('live_visitors') : null]);
  return Response.json({ state: visits === null ? state : `${state}:${visits}`, waiting }, { headers: { 'cache-control': 'no-store' } });
}
