import { GUEST_COOKIE } from '@/server/guest';
import { cleanSlugs } from '@/lib/cards';
import { DbRefusal } from '@/lib/db/repo';
import { savedCards, saveForGuest } from '@/server/saved';

// Saved places. GET ?s=a,b answers with the cards (public listings only). POST {add, remove} keeps a signed-in guest's
// list on the account and answers with it; a visitor's list stays in the browser ({account: false}).
export const dynamic = 'force-dynamic';
const json = (b: unknown, status = 200) => Response.json(b, { status, headers: { 'cache-control': 'no-store' } });
export async function GET(req: Request): Promise<Response> {
  try { return json({ cards: await savedCards(cleanSlugs(new URL(req.url).searchParams.get('s') ?? '')) }); }
  catch { return json({ error: 'The places could not be loaded. Please try again.' }, 503); }
}
export async function POST(req: Request): Promise<Response> {
  const raw = await req.text();
  if (raw.length > 10_000) return json({ error: 'You can keep 60 places at a time.' }, 413);
  let b: { add?: unknown; remove?: unknown };
  try { b = JSON.parse(raw) as typeof b; } catch { return json({ error: 'Pick a place to save.' }, 400); }
  const session = new RegExp(`(?:^|;\\s*)${GUEST_COOKIE}=([a-f0-9]{64})(?:;|$)`).exec(req.headers.get('cookie') ?? '')?.[1] ?? null;
  try { const slugs = await saveForGuest(session, b ?? {}); return json(slugs ? { account: true, slugs } : { account: false }); }
  catch (e) { return json({ error: e instanceof DbRefusal ? e.message : 'The place could not be saved. Please try again.' }, e instanceof DbRefusal ? 422 : 503); }
}
