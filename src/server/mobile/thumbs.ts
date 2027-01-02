// The small photo of a row in the app (REQ-159). Only a public one: a live place of ours, or a live posted listing. The app
// loads pictures without signing in, so a private, signed or token link never goes here.
import type { Block, Doc, Item } from './staff/doc.ts';

export interface Thumbs { slug: Record<string, string>; title: Record<string, string> }
const PHOTO = /^\/api\/photos\/[0-9a-f-]{36}(\?v=\w+)?$/;
/** The smallest public copy of a place's photo, as a whole address; nothing for any other kind of link. */
export const thumbUrl = (path: unknown, site: string): string | undefined => (typeof path === 'string' && PHOTO.test(path) ? `${site}${path}${path.includes('?') ? '&' : '?'}small=1` : undefined);
/** The photo of each live place by its address and by its name. A name two places share has none: it could be the wrong one. */
export function thumbsOf(places: Array<{ slug: string; title: string; images: string[] }>, site: string): Thumbs {
  const t: Thumbs = { slug: {}, title: {} }, count = new Map<string, number>();
  for (const p of places) count.set(p.title, (count.get(p.title) ?? 0) + 1);
  for (const p of places) {
    const u = thumbUrl(p.images[0], site);
    if (!u) continue;
    t.slug[p.slug] = u;
    if (count.get(p.title) === 1) t.title[p.title] = u;
  }
  return t;
}
/** The row with this photo, or with none: whatever picture it carried before is not sent. */
export const pictured = <T extends object>(row: T, url: string | undefined): T & { image?: string } => ({ ...row, image: url });
// A staff row names its place at the start or the end of its title ("BK-10001, Loft", "Loft"), or at the start of the line under it.
function placeOf(it: Item, names: string[]): string | undefined {
  return names.find((n) => it.title === n || it.title.startsWith(`${n}, `) || it.title.startsWith(`${n}: `) || it.title.endsWith(`, ${n}`) || it.title.endsWith(`: ${n}`)
    || it.sub === n || it.sub?.startsWith(`${n}, `) || it.sub?.startsWith(`${n}. `));
}
/** Every list row of a screen that names a live place gets its photo. */
export function pictureDoc(doc: Doc, t: Thumbs): Doc {
  const names = Object.keys(t.title).sort((a, b) => b.length - a.length);
  const walk = (b: Block): Block => {
    if (b.t === 'card') return { ...b, body: b.body.map(walk) };
    if (b.t !== 'list') return b;
    return { ...b, items: b.items.map((it) => { const n = it.image ? undefined : placeOf(it, names); return n ? { ...it, image: t.title[n] } : it; }) };
  };
  return names.length ? { ...doc, blocks: doc.blocks.map(walk) } : doc;
}
