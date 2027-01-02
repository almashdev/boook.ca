import { allowed, matchPage, TABS } from '../../server/mobile/staff/access.ts';
import type { Role } from '../../server/mobile/staff/doc.ts';

// The staff portal's menu (owner's rule: at most 7 groups of at most 7), one short label a page, no two alike. Pages that
// belong together share one link: `more` are the pages opened from a row of buttons on top of it (FamilyNav). A role that may
// not open the first page gets the others as their own links. The app's menu is made from the same list
// (apps/boook-native/src/screens/Staff/menu.ts). Which role may open which page is one list, server/mobile/staff/access.ts;
// the Admin pages are for Admins. Pure, so it is unit tested and the smoke run can open every link of every role.
export type NavLink = { href: string; label: string; more?: NavLink[] };
export type NavGroup = { label: string; links: NavLink[] };
const l = (href: string, label: string, ...more: NavLink[]): NavLink => ({ href, label, ...(more.length ? { more } : {}) });
export const GROUPS: readonly NavGroup[] = [
  { label: 'Today', links: [l('/staff', 'Today'), l('/staff/now', 'Now'), l('/staff/tasks', 'Tasks'), l('/staff/unanswered', 'Unanswered'), l('/staff/alerts', 'Alerts'), l('/staff/approvals', 'Approvals'), l('/staff/activity', 'Activity')] },
  { label: 'Stays', links: [l('/staff/requests', 'Requests'), l('/staff/records', 'Search and files', l('/staff/accounts', 'Accounts')), l('/staff/calendar', 'Calendar'), l('/staff/checkins', 'Check-ins'), l('/staff/verify', 'Guest ID'), l('/staff/deposits', 'Deposits'), l('/staff/reviews', 'Reviews')] },
  { label: 'Operations', links: [l('/staff/turnovers', 'Turnovers'), l('/staff/crew-plan', 'Crew plan'), l('/staff/supplies', 'Supplies'), l('/staff/issues', 'Problems'), l('/staff/maintenance', 'Maintenance'), l('/staff/supplier-prices', 'Supplier prices'), l('/staff/data-checks', 'Data checks')] },
  { label: 'Guests', links: [l('/staff/inbox', 'Inbox'), l('/staff/leads', 'Leads'), l('/staff/phone', 'Phone'), l('/staff/visitors', 'Visitors'), l('/staff/social', 'Social plan', l('/staff/campaigns', 'Email campaigns'), l('/admin/rewards', 'Rewards')), l('/staff/documents', 'Documents to sign')] },
  { label: 'Money', links: [l('/staff/money', 'Payments', l('/staff/invoices', 'Invoices'), l('/staff/tips', 'Tips')), l('/staff/statements', 'Owner statements'), l('/staff/payouts', 'Payouts to owners', l('/admin/payouts', 'Payout approvals')), l('/staff/expenses', 'Expenses'),
    l('/staff/payroll', 'Payroll', l('/staff/commissions', 'Commissions')), l('/staff/accounting', 'Accounting', l('/staff/company', 'Company statement'), l('/admin/taxes', 'Taxes'))] },
  { label: 'Owners', links: [l('/staff/owners', 'Owners', l('/staff/owners/onboarding', 'Onboarding')), l('/admin/listings', 'Listings'), l('/staff/pricing', 'Pricing'), l('/staff/supply', 'Local businesses'), l('/staff/partners', 'Partners', l('/staff/referrals', 'QR referrals')), l('/admin/investors', 'Investors', l('/admin/deck', 'Investor deck'))] },
  { label: 'Admin', links: [l('/admin/settings', 'Settings', l('/admin/terms', 'Terms updates'), l('/staff/agreements', 'Agreement wording'), l('/admin/reply-channels', 'Reply channels')), l('/admin/staff', 'Staff', l('/admin/kpis', 'Team KPIs'), l('/admin/academy', 'Academy setup')), l('/admin/agents', 'Agents'),
    l('/admin/email', 'Email log'), l('/admin/seo', 'SEO', l('/admin/lens', 'Lens')), l('/admin/health', 'Site health', l('/admin/self-healing', 'Self-healing'), l('/admin/logs', 'Logs'))] }
];
/** The person's own pages, under "You" beside the groups. */
export const YOU: readonly NavLink[] = [l('/staff/daily', 'My day'), l('/staff/meetings', 'Meetings'), l('/staff/pay', 'My pay'), l('/staff/agents', 'Agents'), l('/staff/guide', 'Guide'), l('/staff/academy', 'Academy'), l('/staff/bug-reports', 'Bug reports')];

/** The groups with only the pages `may` lets through, empty ones left out. A page behind a closed one gets its own link. */
export const groupsWith = (may: (href: string) => boolean): NavGroup[] => GROUPS.map((g) => ({ label: g.label, links: g.links.flatMap((x) => { const more = (x.more ?? []).filter((m) => may(m.href)); return may(x.href) ? [l(x.href, x.label, ...more)] : more; }) })).filter((g) => g.links.length > 0);
/** Whether this role may open the page at this path. A page with no rule (this list does not know it) stays with its own checks. */
export function mayOpen(role: Role, path: string): boolean {
  if (/^\/admin(\/|$)/.test(path)) return role === 'admin';
  const m = matchPage(path);
  return !m || allowed(m.rule, role);
}
export const homeOf = (role: Role): string => (role === 'crew' ? '/staff/turnovers' : '/staff');
/** This role's groups, empty ones left out. */
export const groupsFor = (role: Role): NavGroup[] => groupsWith((h) => mayOpen(role, h));
export const youFor = (role: Role): NavLink[] => YOU.filter((x) => mayOpen(role, x.href) && (role !== 'admin' || x.href !== '/staff/agents'));   // an Admin's own page has the switches: /admin/agents
/** The four pages at the bottom of a phone (the app's tabs for the role). */
export const barFor = (role: Role): NavLink[] => [...TABS[role].map((t) => l(t.path, t.label)), ...(role === 'crew' ? [l('/staff/pay', 'My pay')] : [])];
/** The pages that share a menu link with this one, itself included; none for a page alone or a record's own page. */
export const familyOf = (groups: readonly NavGroup[], path: string): NavLink[] => groups.flatMap((g) => g.links).filter((x) => x.more).map((x) => [x, ...x.more!]).find((f) => f.some((x) => x.href === path)) ?? [];
/** The link of this menu the page sits under: the longest address the path starts with ("/staff" only for itself). */
export function currentLink(links: readonly NavLink[], path: string): string | null {
  let best: string | null = null;
  for (const { href } of links) if ((path === href || (href !== '/staff' && path.startsWith(`${href}/`))) && href.length > (best?.length ?? 0)) best = href;
  return best;
}
/** Who a page is for, in words: "Admin, Operations and Guest support". */
export function rolesOf(path: string, label: Record<Role, string>): string {
  const names = (Object.keys(label) as Role[]).filter((r) => mayOpen(r, path)).map((r) => label[r]);
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
