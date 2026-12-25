import 'server-only';
import { cookieName } from '@almash/kit/sso';
import { createVisitRoute } from '@almash/kit/live-map/beacon';
import { createLiveMapRoute, type LiveMapRpc } from '@almash/kit/live-map/server';
import { rpc as db } from '@/lib/db/repo';
import { LENS_SKIP } from '@/lib/lens-skip';
import { SLUG, isProduction, origin } from './env';
import { currentStaff } from './session';
import { visitorKey } from './visitor';

// The Live map (REQ-112, kit live-map): the visits come from this site's public pages (POST /api/visit), the map is read by Admin,
// Sales and Guest support, and by the hub on its signed route. The database checks the person again.
const rpc: LiveMapRpc = <T,>(fn: string, a: Record<string, unknown>) => (db as (f: string, x: Record<string, unknown>) => Promise<T>)(fn, a);
const OWN_PAGES = new RegExp(`${LENS_SKIP.source}|^\\/(owner|pay|offer|account-link|unsubscribe|break-glass|admin|staff)(\\/|$)`, 'i');

export const POST = (req: Request): Promise<Response> => createVisitRoute({
  rpc, visitor: (r) => visitorKey(r.headers), skip: OWN_PAGES, host: new URL(origin()).hostname, allowHeadless: !isProduction(),
  staff: (r) => (r.headers.get('cookie') ?? '').split(/;\s*/).some((c) => c.startsWith(`${cookieName(SLUG)}=`))
})(req);

export const MAP_ROLES: readonly string[] = ['admin', 'sales', 'guest_support'];
/** The map's read for one way of signing in: the site's own session, or the phone app's (src/server/mobile/staff.ts). */
export const liveMapFor = (who: (req: Request) => Promise<{ id: string; aal: string; role: string } | null>) =>
  createLiveMapRoute({ rpc, roles: ['sales', 'guest_support'], staff: async (req) => { const s = await who(req); return s && { id: s.id, aal: s.aal, role: s.role }; } });
export const liveMap = liveMapFor(() => currentStaff());
