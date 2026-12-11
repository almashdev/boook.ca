import { gscExchange } from '@almash/kit/seo';
import { constantTimeEqual } from '@almash/kit/sso';
import { gscConfig } from '@/integrations/search';
import { rpc } from '@/lib/db/repo';
import { currentStaff } from '@/server/session';
import { GSC_STATE_PREFIX, gscDeepLink } from '@/server/mobile/admin/gsc';
import { gscNativeFinish } from '@/server/mobile/admin/gsc-server';

export const dynamic = 'force-dynamic';
const STATE = 'boook_gsc_state';
const back = (why: string) => new Response(null, { status: 303, headers: { location: `/admin/seo?gsc=${why}`, 'cache-control': 'no-store', 'set-cookie': `${STATE}=; Path=/admin/seo; Max-Age=0; HttpOnly; Secure; SameSite=Lax` } });

// Google sends the Admin back here with a one-time code. The refresh token goes straight to the database vault
// (app.gsc_connect checks the person is an Admin); it is never logged and never reaches the browser.
export async function GET(req: Request) {
  const url = new URL(req.url);
  // The app's flow (src/server/mobile/admin/gsc-server.ts): the state is signed and names the app session, no cookie is read,
  // and the answer is a deep link back into the app with a result word only.
  const sent = url.searchParams.get('state') ?? '';
  if (sent.startsWith(GSC_STATE_PREFIX)) return new Response(null, { status: 303, headers: { location: gscDeepLink(await gscNativeFinish(sent, url.searchParams.get('code'))), 'cache-control': 'no-store' } });
  const cookie = (name: string) => (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);
  const me = await currentStaff();
  const state = cookie(STATE), code = url.searchParams.get('code');
  if (!me || me.role !== 'admin' || !state || !code || !constantTimeEqual(state, url.searchParams.get('state') ?? '')) return back('failed');
  try {
    const got = await gscExchange(gscConfig(), code);
    if (!got.scopeOk) return back('scope');
    if (!got.refreshToken) return back('failed');
    await rpc('gsc_connect', { p_token: got.refreshToken, p_email: got.email ?? '', p_staff: me.id });
    return back('ok');
  } catch (e) {
    return back((e as { code?: string }).code === '55000' ? 'vault' : 'failed');
  }
}
