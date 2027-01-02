import 'server-only';
import { customerLoginRoutes, customerSignInNotice } from '@almash/kit/customer-login';
import { createHubSwitch } from '@/lib/customer-login-local/on';
import { rpc } from '@/lib/db/repo';
import { env, origin, SLUG } from './env';
import { guestCookie } from './guest';
import { jtiStore } from './sso';

// One Almash login for customers (platform REQ-114, kit customer-login): the hub proves the email address, app.account_almash
// (0276) opens the account it belongs to here. There is no sign-up: an account starts with a request.
// An owner with payout details on file keeps the emailed link.
const hub = { hubPublicUrl: env('HUB_PUBLIC_URL'), hubInternalUrl: env('HUB_INTERNAL_URL'), hubIssuer: env('HUB_ISSUER'), keyId: env('HUB_KEY_ID'), keySecret: env('HUB_KEY_SECRET') };
export const almash = customerLoginRoutes({
  slug: SLUG, env: hub, jti: jtiStore, hosts: [new URL(origin()).host], signInPath: '/account/sign-in',
  openCustomerSession: async ({ email }) => {
    const r = await rpc<{ ok: true; session: string } | { ok: false; reason: 'no_account' | 'own_way_in' }>('account_almash', { p_email: email });
    if (r.ok) return { ok: true, setCookies: [guestCookie(r.session)] };
    // the kit has no word for this one: back to the sign-in page, with no session and our own notice
    return r.reason === 'own_way_in' ? { ok: true, setCookies: [], next: '/account/sign-in?next=/owner&almash=own_way_in' } : { ok: false, reason: r.reason };
  }
});
export const almashNotice = (reason: unknown): string | null =>
  reason === 'own_way_in' ? 'Your owner account has payout details on file, so the Almash login does not open it. Use the sign-in link by email below.' : customerSignInNotice(reason);
/** The button shows only while the hub has the login switched on for this site. */
export const almashLoginOn = createHubSwitch({ slug: SLUG, hubUrl: hub.hubInternalUrl, ready: !!(hub.hubPublicUrl && hub.keyId && hub.keySecret) });
