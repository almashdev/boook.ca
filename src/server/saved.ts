import 'server-only';
import { rpc } from '@/lib/db/repo';
import { cleanSlugs, toCard, type Card } from '@/lib/cards';
import { queueMail, stopDatesUrl } from './mail';
import { catalogue } from './public';

// Saved places and the "tell me when these dates open" alerts (migration 0142).
/** Cards for the saved slugs, in that order. A place that is no longer listed is left out. */
export async function savedCards(slugs: string[]): Promise<Card[]> {
  if (!slugs.length) return [];
  const all = new Map((await catalogue()).map((l) => [l.slug, l]));
  return slugs.flatMap((s) => { const l = all.get(s); return l ? [toCard(l)] : []; });
}
/** Keeps a signed-in guest's list on the account; null when nobody is signed in (the browser keeps it then). */
export async function saveForGuest(session: string | null, b: { add?: unknown; remove?: unknown }): Promise<string[] | null> {
  if (!session) return null;
  const me = await rpc<{ id: string } | null>('account_me', { p_session: session });
  return me ? rpc<string[]>('account_saved_set', { p_session: session, p: { add: cleanSlugs(b.add), remove: cleanSlugs(b.remove) } }) : null;
}
/** The tick: one email for each wait whose nights are all available now. */
export async function sendDatesOpen(): Promise<{ sent: number }> {
  const due = await rpc<Array<{ id: string; email: string; token: string; slug: string; title: string; location: string; check_in: string; check_out: string }>>('date_watch_due', { p_limit: 50 });
  for (const d of due) await queueMail(d.email, 'dates_open', { listing: d.title, location: d.location, checkIn: d.check_in, checkOut: d.check_out, url: `/book/${d.slug}?from=${d.check_in}&to=${d.check_out}`, stopUrl: stopDatesUrl(d.token) }, d.id)
    .catch(() => console.error(`date alert ${d.id}: email not queued`));
  return { sent: due.length };
}
