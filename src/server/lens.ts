import 'server-only';
import { cookieName } from '@almash/kit/sso';
import { createLensIngest, createLensStaff } from '@almash/kit/lens/server';
import { rpc } from '@/lib/db/repo';
import { LENS_SKIP } from '@/lib/lens-skip';
import { GUEST_COOKIE } from './guest';
import { SLUG, isProduction } from './env';
import { currentStaff } from './session';
import { visitorKey } from './visitor';

// Lens (REQ-103, kit 0.41.1): the recorder's route and the staff route. A signed-in person keeps clicks only, no page copy,
// never watched live: the guest cookie (guests and owners: one customer account, its kind says which), the hub SSO cookie
// (staff and crew, and break-glass) and the investor cookie. Partners have no sign-in here. Admin and Sales only, after
// the second step (the database checks aal2 again).
const SIGNED = [cookieName(SLUG), GUEST_COOKIE, `__Host-${SLUG}-investor`, `${SLUG}-investor`];
const signedIn = (req: Request) => (req.headers.get('cookie') ?? '').split(/;\s*/).some((c) => SIGNED.some((n) => c.startsWith(`${n}=`)));
const call = <T,>(fn: string, a: Record<string, unknown>) => (rpc as (f: string, x: Record<string, unknown>) => Promise<T>)(fn, a);
export const lensIngest = createLensIngest({ rpc: call, visitor: (req) => visitorKey(req.headers), signedIn, skip: LENS_SKIP, allowHeadless: !isProduction() });
export const lensStaff = createLensStaff({
  rpc: call,
  staff: async () => { const s = await currentStaff(); return s && s.aal === 'aal2' && (s.role === 'admin' || s.role === 'sales') ? { id: s.id, aal: s.aal } : null; },
  stale: lensIngest.stale
});
