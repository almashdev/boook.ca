import { DbRefusal } from '@/lib/db/repo';
import { refusalStatus } from '@/lib/db/postgrest';
import { capture, cleanInput, FormProblem } from '@/server/capture';
import { clientIp } from '@/server/env';
import { fromOwnPage } from '@/lib/own-page';
import { visitorKey } from '@/server/visitor';
import { REF_COOKIE } from '@/server/referral';

// Every public form posts here: stay request, contact, concierge partner, prize claim.
export async function POST(req: Request): Promise<Response> {
  const raw = await req.text();
  if (raw.length > 20_000) return Response.json({ error: 'That message is too long. Please shorten it.' }, { status: 413 });
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return Response.json({ error: 'The form could not be read. Reload the page and try again.' }, { status: 400 }); }
  try {
    // the referral partner's code, kept on the device by /r/<code>
    const ref = new RegExp(`(?:^|;\\s*)${REF_COOKIE}=([a-z0-9]{4,24})(?:;|$)`).exec(req.headers.get('cookie') ?? '')?.[1];
    return Response.json(await capture({ ...cleanInput(body), ref }, { ip: clientIp(req.headers), visitor: await visitorKey(req.headers), ownPage: fromOwnPage(req.headers) }), { headers: { 'cache-control': 'no-store' } });
  } catch (e) {
    if (e instanceof FormProblem) return Response.json({ error: e.message }, { status: 400 });
    if (e instanceof DbRefusal) return Response.json({ error: e.message }, { status: refusalStatus(e) });
    console.error('capture failed');
    return Response.json({ error: 'Something went wrong on our side. Please try again in a moment.' }, { status: 503 });
  }
}
