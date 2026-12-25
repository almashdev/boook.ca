import { allowed, matchPage, TABS } from '../../server/mobile/staff/access.ts';
import type { Role } from '../../server/mobile/staff/doc.ts';

// The staff portal's menu: at most 7 groups, one short label a page, no two alike. Which role may open which page is
// one list, server/mobile/staff/access.ts (the app reads it too); the Admin pages are for Admins. Pure, so it is unit
// tested and the smoke run can open every link of every role.
export type NavLink = { href: string; label: string };
export type NavGroup = { label: string; links: NavLink[] };
const l = (href: string, label: string): NavLink => ({ href, label });
const GROUPS: NavGroup[] = [
  { label: 'Today', links: [l('/staff', 'Today'), l('/staff/now', 'Now'), l('/staff/daily', 'My day'), l('/staff/tasks', 'Tasks'), l('/staff/unanswered', 'Unanswered'), l('/staff/alerts', 'Alerts'), l('/staff/approvals', 'Approvals'), l('/staff/activity', 'Activity')] },
  { label: 'Stays', links: [l('/staff/requests', 'Requests'), l('/staff/records', 'Search and files'), l('/staff/calendar', 'Calendar'), l('/staff/checkins', 'Check-ins'), l('/staff/verify', 'Guest ID'), l('/staff/deposits', 'Deposits'), l('/staff/reviews', 'Reviews')] },
  { label: 'Operations', links: [l('/staff/turnovers', 'Turnovers'), l('/staff/crew-plan', 'Crew plan'), l('/staff/supplies', 'Supplies'), l('/staff/issues', 'Problems'), l('/staff/maintenance', 'Maintenance'), l('/staff/data-checks', 'Data checks')] },
  { label: 'Guests', links: [l('/staff/inbox', 'Inbox'), l('/staff/leads', 'Leads'), l('/staff/phone', 'Phone'), l('/staff/visitors', 'Visitors'), l('/staff/partners', 'Partners'), l('/staff/supply', 'Local businesses'), l('/staff/referrals', 'QR referrals'), l('/staff/social', 'Social plan'), l('/admin/rewards', 'Rewards')] },
  { label: 'Money', links: [l('/staff/money', 'Payments'), l('/staff/statements', 'Owner statements'), l('/staff/payouts', 'Payouts to owners'), l('/admin/payouts', 'Payout approvals'), l('/staff/expenses', 'Expenses'), l('/staff/commissions', 'Commissions'), l('/staff/payroll', 'Payroll'), l('/staff/tips', 'Tips'), l('/staff/accounting', 'Accounting'), l('/staff/company', 'Company statement'), l('/admin/taxes', 'Taxes')] },
  { label: 'Owners', links: [l('/staff/owners', 'Owners'), l('/staff/owners/onboarding', 'Onboarding'), l('/admin/listings', 'Listings'), l('/staff/pricing', 'Pricing'), l('/admin/investors', 'Investors'), l('/admin/deck', 'Investor deck')] },
  { label: 'Admin', links: [l('/admin/settings', 'Settings'), l('/admin/staff', 'Staff'), l('/admin/agents', 'Agents'), l('/admin/kpis', 'Team KPIs'), l('/admin/terms', 'Terms updates'), l('/admin/academy', 'Academy setup'), l('/admin/reply-channels', 'Reply channels'), l('/admin/email', 'Email log'), l('/admin/seo', 'SEO'), l('/admin/lens', 'Lens'), l('/admin/health', 'Site health'), l('/admin/self-healing', 'Self-healing'), l('/admin/logs', 'Logs')] }
];
/** The person's own pages, under "You" beside the groups. */
const YOU: NavLink[] = [l('/staff/pay', 'My pay'), l('/staff/agents', 'Agents'), l('/staff/guide', 'Guide'), l('/staff/academy', 'Academy'), l('/staff/bug-reports', 'Bug reports')];

/** Whether this role may open the page at this path. A page with no rule (this list does not know it) stays with its own checks. */
export function mayOpen(role: Role, path: string): boolean {
  if (/^\/admin(\/|$)/.test(path)) return role === 'admin';
  const m = matchPage(path);
  return !m || allowed(m.rule, role);
}
export const homeOf = (role: Role): string => (role === 'crew' ? '/staff/turnovers' : '/staff');
/** This role's groups, empty ones left out. */
export const groupsFor = (role: Role): NavGroup[] => GROUPS.map((g) => ({ label: g.label, links: g.links.filter((x) => mayOpen(role, x.href)) })).filter((g) => g.links.length > 0);
export const youFor = (role: Role): NavLink[] => YOU.filter((x) => mayOpen(role, x.href) && (role !== 'admin' || x.href !== '/staff/agents'));   // an Admin's own page has the switches: /admin/agents
/** The four pages at the bottom of a phone (the app's tabs for the role). */
export const barFor = (role: Role): NavLink[] => [...TABS[role].map((t) => l(t.path, t.label)), ...(role === 'crew' ? [l('/staff/pay', 'My pay')] : [])];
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
