import 'server-only';
import { gscConsentUrl, gscExchange } from '@almash/kit/seo';
import { gscConfig } from '@/integrations/search';
import { rpc } from '@/lib/db/repo';
import { env } from '../../env';
import { mintGscState, readGscState, type GscResult } from './gsc';

/** The consent URL for an Admin who is signed in in the app. Null when Google is not set up or the secret is missing. */
export function gscNativeStart(bind: { staff: string; sid: string; th: string }): string | null {
  const secret = env('SESSION_SECRET');
  return secret ? gscConsentUrl(gscConfig(), mintGscState(secret, bind).state) : null;
}

/**
 * Google's callback for a native state (the site's own cookie state is handled in the route as before). The state is
 * spent first, so a replay fails; the Admin's app session must still be open; the refresh token goes straight to the
 * database vault (app.gsc_connect checks the person is an Admin) and is never logged or sent to the app.
 */
export async function gscNativeFinish(state: string, code: string | null): Promise<GscResult> {
  const secret = env('SESSION_SECRET');
  const s = secret ? readGscState(secret, state) : null;
  if (!s || !code) return 'failed';
  const fresh = await rpc<boolean>('rate_check', { p_key: `gsc-native:${s.nonce}`, p_max: 1, p_window: '10 minutes' }).catch(() => false);
  if (!fresh) return 'failed';
  const live = s.th
    ? await rpc<{ staff_id: string; role: string } | null>('staff_app_open', { p_token_hash: s.th }).then((r) => !!r && r.staff_id === s.staff && r.role === 'admin').catch(() => false)
    : await rpc<boolean>('session_ok', { p_sid: s.sid, p_staff: s.staff }).catch(() => false);
  if (!live) return 'failed';
  try {
    const got = await gscExchange(gscConfig(), code);
    if (!got.scopeOk) return 'scope';
    if (!got.refreshToken) return 'failed';
    await rpc('gsc_connect', { p_token: got.refreshToken, p_email: got.email ?? '', p_staff: s.staff });
    return 'ok';
  } catch (e) {
    return (e as { code?: string }).code === '55000' ? 'vault' : 'failed';
  }
}
