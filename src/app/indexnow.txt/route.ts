import { indexNowKey } from '@almash/kit/seo';
import { origin } from '@/server/env';

export const dynamic = 'force-dynamic';
// The IndexNow key file (keyLocation in every submission). The key comes from the site's address: no setting to forget (almash REQ-151).
export function GET(): Response {
  return new Response(indexNowKey(origin()), { headers: { 'content-type': 'text/plain; charset=utf-8' } });
}
