import { rpc } from '@/lib/db/repo';

// One click in a date alert stops every alert of that address (mail apps POST here; a person's click lands on the page).
const stop = async (req: Request) => { const t = new URL(req.url).searchParams.get('t') ?? ''; return /^[a-f0-9]{64}$/.test(t) && (await rpc<boolean>('date_watch_stop', { p_token: t }).catch(() => false)); };
export async function POST(req: Request): Promise<Response> { return new Response(null, { status: (await stop(req)) ? 200 : 400 }); }
export async function GET(req: Request): Promise<Response> {
  return Response.redirect(new URL(`/unsubscribe?done=${(await stop(req)) ? 'dates' : '0'}`, req.url), 303);
}
