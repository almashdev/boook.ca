import { rpc } from '@/lib/db/repo';
import { currentStaff } from '@/server/session';

// The staff portal's live stamp (kit/live): one short hash of the topic versions. Staff only.
export async function GET(): Promise<Response> {
  const staff = await currentStaff();
  if (!staff) return new Response('Not found', { status: 404 });
  const [state, waiting] = await Promise.all([rpc<string>('live_state'), rpc<number | null>('staff_waiting', { p_staff: staff.id }).catch(() => null)]);
  return Response.json({ state, waiting }, { headers: { 'cache-control': 'no-store' } });
}
