// The staff menu: every page a role may open, in at most seven groups of at most seven, plus a find box over all of them.
// The server says which staff pages the role has (GET /staff/menu); Admin pages are added for an admin. Pure, for node --test.
import type { IconName } from '../../icon-paths.ts';
import { ADMIN_PAGES, ADMIN_LINKS } from '../Admin/pages.ts';

export type Entry = { label: string; path: string; lead?: string };
export type Group = { title: string; icon: IconName; entries: Entry[]; reports?: { title: string; entries: Entry[] } };
const PLAN: Array<{ title: string; icon: IconName; paths: string[]; reports?: string[]; under?: string }> = [
  { title: 'Stays', icon: 'stays', paths: ['/staff/now', '/staff/turnovers', '/staff/checkins', '/staff/verify', '/staff/issues', '/staff/maintenance', '/staff/calendar', '/staff/requests'], under: 'My day, plans and files', reports: ['/staff/daily', '/staff/tasks', '/staff/alerts', '/staff/crew-plan', '/staff/supplies', '/staff/pricing', '/staff/records', '/staff/search'] },
  { title: 'Guests and leads', icon: 'people', paths: ['/staff/leads', '/staff/phone', '/staff/unanswered', '/staff/reviews', '/staff/visitors', '/staff/social', '/staff/inbox'], under: 'Local businesses', reports: ['/staff/supply'] },
  { title: 'Owners and listings', icon: 'building', paths: ['/admin/listings', '/staff/owners', '/staff/owners/onboarding', '/staff/partners', '/staff/referrals', '/admin/investors', '/admin/deck'] },
  { title: 'Money', icon: 'money', paths: ['/staff/money', '/staff/deposits', '/staff/statements', '/staff/payouts', '/staff/expenses', '/staff/tips', '/admin/payouts'] },
  { title: 'Books and pay', icon: 'receipt', paths: ['/staff/accounting', '/staff/company', '/staff/payroll', '/staff/commissions', '/staff/approvals', '/admin/taxes', '/admin/rewards'] },
  { title: 'Team and learning', icon: 'book', paths: ['/staff/pay', '/staff/activity', '/staff/guide', '/staff/academy', '/staff/agents', '/admin/agents'], under: 'Staff and targets', reports: ['/admin/staff', '/admin/kpis', '/admin/academy'] },
  { title: 'Site and settings', icon: 'settings', paths: ['/admin/settings', '/admin/terms', '/admin/reply-channels', '/staff/data-checks', '/staff/bug-reports'], under: 'Site reports', reports: ['/admin/health', '/admin/self-healing', '/admin/logs', '/admin/email', '/admin/lens', '/admin/seo'] }
];
const adminEntries = (): Entry[] => Object.entries(ADMIN_LINKS).filter(([p]) => p !== '/admin' && !p.includes('[')).map(([path, k]) => { const a = ADMIN_PAGES[k as keyof typeof ADMIN_PAGES]; return { path, label: path === '/admin/payouts' ? 'Bank checks and payouts' : a.title, lead: a.lead }; });

export function menuGroups(o: { more: Entry[]; tabs: Array<{ path: string }>; admin: boolean }): Group[] {
  const onBar = new Set(o.tabs.map((t) => t.path));
  const all = [...o.more, ...(o.admin ? adminEntries() : [])].filter((e) => !onBar.has(e.path));
  const by = new Map(all.map((e) => [e.path, e]));
  const pick = (paths: string[]) => paths.map((p) => by.get(p)).filter((e): e is Entry => !!e);
  const groups: Group[] = PLAN.map((g) => { const r = pick(g.reports ?? []); return { title: g.title, icon: g.icon, entries: pick(g.paths), ...(r.length ? { reports: { title: g.under ?? 'More', entries: r } } : {}) }; });
  // a page added on the server before this list knows it still shows
  const known = new Set(PLAN.flatMap((g) => [...g.paths, ...(g.reports ?? [])])), rest = all.filter((e) => !known.has(e.path));
  if (rest.length) groups[groups.length - 1]!.entries.push(...rest);
  return groups.filter((g) => g.entries.length || g.reports);
}
export function findPages(groups: Group[], q: string): Entry[] {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return groups.flatMap((g) => [...g.entries, ...(g.reports?.entries ?? [])].filter((e) => { const t = `${e.label} ${e.lead ?? ''} ${g.title}`.toLowerCase(); return words.every((w) => t.includes(w)); }));
}
