import { origin } from '@/server/env';
import { currentGuest } from '@/server/guest';
import { currentStaff } from '@/server/session';

export const dynamic = 'force-dynamic';
// Where the store app starts: a staff member's portal, a guest's stays, or the places to book for anyone else.
export async function GET(): Promise<Response> {
  const to = (await currentStaff()) ? '/staff' : (await currentGuest()) ? '/account' : '/book';
  return new Response(null, { status: 307, headers: { location: origin() + to, 'cache-control': 'no-store' } });
}
