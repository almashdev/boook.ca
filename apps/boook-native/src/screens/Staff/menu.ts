// The staff menu: every page a role may open, in at most seven groups of at most seven, plus a find box over all of them. The
// groups and names are the site's own (src/features/portal/nav.ts): pages that share a link there are under "More in" here.
// The server says which staff pages the role has (GET /staff/menu); Admin pages are added for an admin. Pure, for node --test.
import { groupsWith, YOU } from '../../../../../src/features/portal/nav.ts';
import type { IconName } from '../../icon-paths.ts';
import { ADMIN_PAGES, ADMIN_LINKS } from '../Admin/pages.ts';

export type Entry = { label: string; path: string; lead?: string };
export type Group = { title: string; icon: IconName; entries: Entry[]; reports?: { title: string; entries: Entry[] } };
const ICON: Record<string, IconName> = { Today: 'dashboard', Stays: 'stays', Operations: 'turnover', Guests: 'people', Money: 'money', Owners: 'building', Admin: 'settings' };
const adminEntries = (): Entry[] => Object.entries(ADMIN_LINKS).filter(([p]) => p !== '/admin' && !p.includes('[')).map(([path, k]) => { const a = ADMIN_PAGES[k as keyof typeof ADMIN_PAGES]; return { path, label: a.title, lead: a.lead }; });


export type MenuOf = { more: Entry[]; tabs: Array<{ path: string }>; admin: boolean };
function pages(o: MenuOf): Map<string, Entry> {
  const onBar = new Set(o.tabs.map((t) => t.path));
  return new Map([...o.more, ...(o.admin ? adminEntries() : [])].filter((e) => !onBar.has(e.path)).map((e) => [e.path, e]));
}
export function menuGroups(o: MenuOf): Group[] {
  const by = pages(o), shown = new Set(['/staff/search' /* the menu's own search button */, ...YOU.map((x) => x.href)]);
  const entry = (x: { href: string; label: string }): Entry[] => { shown.add(x.href); const e = by.get(x.href); return e ? [{ ...e, label: x.label }] : []; };
  const may = (h: string) => by.has(h) || o.tabs.some((t) => t.path === h);
  const groups: Group[] = groupsWith(may).map((g) => { const more = g.links.flatMap((x) => x.more ?? []).flatMap(entry); return { title: g.label, icon: ICON[g.label]!, entries: g.links.flatMap(entry), ...(more.length ? { reports: { title: `More in ${g.label}`, entries: more } } : {}) }; });
  // a page added on the server before this list knows it still shows
  const rest = [...by.values()].filter((e) => !shown.has(e.path)), last = groups[groups.length - 1];
  if (rest.length && last) last.reports = { title: last.reports?.title ?? `More in ${last.title}`, entries: [...(last.reports?.entries ?? []), ...rest] };
  return groups.filter((g) => g.entries.length || g.reports);
}
/** The person's own pages, on their own card, as under "You" on the site. */
export const youPages = (o: MenuOf): Entry[] => { const by = pages(o); return YOU.flatMap((x) => { const e = by.get(x.href); return e ? [{ ...e, label: x.label }] : []; }); };
export function findPages(groups: Group[], q: string): Entry[] {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return groups.flatMap((g) => [...g.entries, ...(g.reports?.entries ?? [])].filter((e) => { const t = `${e.label} ${e.lead ?? ''} ${g.title}`.toLowerCase(); return words.every((w) => t.includes(w)); }));
}
