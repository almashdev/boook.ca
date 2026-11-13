import { rpc } from '@/lib/db/repo';
import { currentStaff } from '@/server/session';

// The staff portal's live stamp (kit/live): one short hash of the topic versions. Staff only.
export async function GET(): Promise<Response> {
  if (!(await currentStaff())) return new Response('Not found', { status: 404 });
  return Response.json({ state: await rpc<string>('live_state') }, { headers: { 'cache-control': 'no-store' } });
}
