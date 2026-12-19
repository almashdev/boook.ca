import 'server-only';
import { cookieName } from '@almash/kit/sso';
import { createLensIngest, createLensStaff } from '@almash/kit/lens/server';
import { rpc } from '@/lib/db/repo';
import { LENS_SKIP } from '@/lib/lens-skip';
import { GUEST_COOKIE } from './guest';
import { SLUG, isProduction } from './env';
import { currentStaff } from './session';
import { visitorKey } from './visitor';

// Lens (REQ-103, kit 0.41.0): the recorder's route and the staff route. A guest, owner, investor or staff cookie means a
// signed-in person: clicks only, no page copy, never watched live. Admin and Sales only, after the second step.
const SIGNED = [cookieName(SLUG), GUEST_COOKIE, `__Host-${SLUG}-investor`, `${SLUG}-investor`];
const signedIn = (req: Request) => (req.headers.get('cookie') ?? '').split(/;\s*/).some((c) => SIGNED.some((n) => c.startsWith(`${n}=`)));
const call = <T,>(fn: string, a: Record<string, unknown>) => (rpc as (f: string, x: Record<string, unknown>) => Promise<T>)(fn, a);
export const lensIngest = createLensIngest({ rpc: call, visitor: (req) => visitorKey(req.headers), signedIn, skip: LENS_SKIP, allowHeadless: !isProduction() });
export const lensStaff = createLensStaff({
  rpc: call,
  staff: async () => { const s = await currentStaff(); return s && s.aal === 'aal2' && (s.role === 'admin' || s.role === 'sales') ? { id: s.id } : null; },
  stale: lensIngest.stale
});
