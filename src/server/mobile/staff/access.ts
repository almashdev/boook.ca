import type { Role } from './doc.ts';

// Who may open which page and which tabs each role sees. The same lists as the site XX. The database door checks
// the role again on every read and write: this layer only keeps a role away from screens it cannot use.
type Rule = { pattern: string; roles?: readonly Role[]; label: string };
const A: readonly Role[] = ['admin'];
const AF: readonly Role[] = ['admin', 'finance'];
const NOCREW: readonly Role[] = ['admin', 'sales', 'guest_support', 'operations', 'finance'];
const OPS: readonly Role[] = ['admin', 'operations', 'guest_support'];
export const PAGES: readonly Rule[] = [
  { pattern: '/staff', label: 'Today', roles: NOCREW }, { pattern: '/staff/search', label: 'Search', roles: NOCREW }, { pattern: '/staff/now', label: 'Now', roles: NOCREW }, { pattern: '/staff/requests', label: 'Requests', roles: NOCREW },
  { pattern: '/staff/requests/new', label: 'New request by phone', roles: ['admin', 'sales', 'guest_support'] }, { pattern: '/staff/requests/[id]', label: 'Stay request', roles: NOCREW }, { pattern: '/staff/house/[id]', label: 'House guide', roles: OPS }, { pattern: '/staff/calendar', label: 'Calendar', roles: NOCREW },
  { pattern: '/staff/turnovers', label: 'Turnovers', roles: [...OPS, 'crew'] }, { pattern: '/staff/turnovers/[id]', label: 'Turnover', roles: [...OPS, 'crew'] },
  { pattern: '/staff/checkins', label: 'Check-ins', roles: [...OPS, 'crew'] }, { pattern: '/staff/checkins/[id]', label: 'Check-in visit', roles: [...OPS, 'crew'] },
  { pattern: '/staff/verify', label: 'Guest ID', roles: ['admin', 'guest_support', 'operations'] },
  { pattern: '/staff/inbox', label: 'Inbox', roles: ['admin', 'guest_support', 'sales', 'operations'] }, { pattern: '/staff/inbox/[id]', label: 'Conversation', roles: ['admin', 'guest_support', 'sales', 'operations'] },
  { pattern: '/staff/issues', label: 'Problems', roles: ['admin', 'guest_support', 'operations'] }, { pattern: '/staff/issues/[id]', label: 'Problem', roles: ['admin', 'guest_support', 'operations'] },
  { pattern: '/staff/maintenance', label: 'Maintenance', roles: OPS }, { pattern: '/staff/reviews', label: 'Reviews', roles: ['admin', 'guest_support', 'operations', 'sales'] },
  { pattern: '/staff/unanswered', label: 'Unanswered', roles: NOCREW }, { pattern: '/staff/tasks', label: 'Tasks', roles: NOCREW },
  { pattern: '/staff/leads', label: 'Leads', roles: NOCREW }, { pattern: '/staff/leads/[id]', label: 'Lead', roles: NOCREW }, { pattern: '/staff/phone', label: 'Phone', roles: NOCREW }, { pattern: '/staff/visitors', label: 'Visitors', roles: NOCREW },
  { pattern: '/staff/money', label: 'Money', roles: AF }, { pattern: '/staff/invoices', label: 'Invoices', roles: AF }, { pattern: '/staff/deposits', label: 'Deposits', roles: ['admin', 'finance', 'operations', 'guest_support'] },
  { pattern: '/staff/owners', label: 'Owners', roles: ['admin', 'sales', 'operations', 'finance', 'guest_support'] }, { pattern: '/staff/owners/[id]', label: 'Owner', roles: ['admin', 'sales', 'operations', 'finance', 'guest_support'] },
  { pattern: '/staff/data-checks', label: 'Data checks', roles: ['admin', 'sales', 'operations', 'finance', 'guest_support'] },
  { pattern: '/staff/owners/onboarding', label: 'Owner onboarding', roles: ['admin', 'sales', 'operations', 'guest_support'] }, { pattern: '/staff/owners/listing/[id]', label: 'Property review', roles: ['admin', 'sales', 'operations', 'finance', 'guest_support'] },
  { pattern: '/staff/statements', label: 'Statements', roles: AF }, { pattern: '/staff/statements/[id]', label: 'Statement', roles: AF }, { pattern: '/staff/payouts', label: 'Payouts', roles: AF },
  { pattern: '/staff/expenses', label: 'Expenses', roles: ['admin', 'finance', 'operations'] }, { pattern: '/staff/partners', label: 'Partners', roles: ['admin', 'sales', 'finance'] },
  { pattern: '/staff/supply', label: 'Local businesses', roles: ['admin', 'sales', 'guest_support', 'operations'] },
  { pattern: '/staff/referrals', label: 'QR referrals', roles: ['admin', 'sales', 'operations'] }, { pattern: '/staff/approvals', label: 'Approvals', roles: A },
  { pattern: '/staff/documents', label: 'Documents to sign', roles: NOCREW }, { pattern: '/staff/documents/[id]', label: 'Document to sign', roles: NOCREW },
  { pattern: '/staff/alerts', label: 'Alerts' }, { pattern: '/staff/activity', label: 'Activity', roles: NOCREW }, { pattern: '/staff/commissions', label: 'Commissions', roles: AF }, { pattern: '/staff/payroll', label: 'Payroll', roles: AF },
  { pattern: '/staff/company', label: 'Company statement', roles: AF }, { pattern: '/staff/pay', label: 'My pay' }, { pattern: '/staff/agents', label: 'Agents' }, { pattern: '/staff/guide', label: 'Guide' }, { pattern: '/staff/academy', label: 'Academy' }, { pattern: '/staff/academy/[slug]', label: 'Academy section' },
  { pattern: '/staff/daily', label: 'My day' }, { pattern: '/staff/meetings', label: 'Meetings' }, { pattern: '/staff/campaigns', label: 'Email campaigns', roles: ['admin', 'sales'] }, { pattern: '/staff/crew-plan', label: 'Crew plan', roles: [...OPS, 'crew'] }, { pattern: '/staff/supplies', label: 'Supplies', roles: [...OPS, 'crew'] }, { pattern: '/staff/supplier-prices', label: 'Supplier prices', roles: ['admin', 'operations'] }, { pattern: '/staff/pricing', label: 'Pricing', roles: NOCREW }, { pattern: '/staff/records', label: 'Search and files', roles: NOCREW },
  { pattern: '/staff/accounts', label: 'Accounts', roles: A }, { pattern: '/staff/agreements', label: 'Agreement wording', roles: A },
  { pattern: '/staff/social', label: 'Social plan', roles: ['admin', 'sales'] }, { pattern: '/staff/tips', label: 'Tips', roles: AF }, { pattern: '/staff/accounting', label: 'Accounting', roles: AF }, { pattern: '/staff/bug', label: 'Report a problem' }, { pattern: '/staff/bug-reports', label: 'Bug reports' }
];
const toRe = (p: string) => new RegExp(`^${p.replace(/\[[a-z]+\]/g, '([A-Za-z0-9-]{1,120})')}$`);
export type Match = { rule: Rule; id: string | null };
/** The page rule a path (no query) opens, and its id. Null when it is not a staff page. */
export function matchPage(path: string): Match | null {
  const clean = path.split('?')[0]!.replace(/\/+$/, '') || '/';
  const exact = PAGES.find((r) => r.pattern === clean); // "/staff/owners/onboarding" is its own page, not the owner "onboarding"
  if (exact) return { rule: exact, id: null };
  for (const rule of PAGES) { const m = toRe(rule.pattern).exec(clean); if (m) return { rule, id: m[1] ?? null }; }
  return null;
}
export const allowed = (rule: Rule, role: Role): boolean => !rule.roles || rule.roles.includes(role);
/** Takes away the ways to pages this role cannot open (an alert about a problem, seen by Sales): the words stay, the tap goes. */
export function openable<T>(x: T, role: Role): T {
  const shut = (go: unknown): boolean => { if (typeof go !== 'string') return false; if (go.startsWith('/admin')) return role !== 'admin'; const m = go.startsWith('/staff') ? matchPage(go.split('#')[0]!) : null; return !!m && !allowed(m.rule, role); };
  if (Array.isArray(x)) return x.filter((y) => !(y && typeof y === 'object' && (y as { t?: string }).t === 'link' && shut((y as { go?: string }).go))).map((y) => openable(y, role)) as T;
  if (!x || typeof x !== 'object') return x;
  return Object.fromEntries(Object.entries(x).filter(([k, v]) => k !== 'go' || !shut(v)).map(([k, v]) => [k, openable(v, role)])) as T;
}
/** Every role may see these paths in "More". The site's menu, for this role. */
export const menuFor = (role: Role): Array<{ label: string; path: string }> => PAGES.filter((r) => !r.pattern.includes('[') && r.pattern !== '/staff/requests/new' && r.pattern !== '/staff/bug' && !(role === 'admin' && r.pattern === '/staff/agents') /* an Admin has /admin/agents */ && allowed(r, role)).map((r) => ({ label: r.label, path: r.pattern }));
export const TABS: Record<Role, Array<{ id: string; label: string; path: string }>> = {
  admin: [{ id: 'today', label: 'Today', path: '/staff' }, { id: 'requests', label: 'Requests', path: '/staff/requests' }, { id: 'inbox', label: 'Inbox', path: '/staff/inbox' }, { id: 'calendar', label: 'Calendar', path: '/staff/calendar' }],
  sales: [{ id: 'today', label: 'Today', path: '/staff' }, { id: 'leads', label: 'Leads', path: '/staff/leads' }, { id: 'requests', label: 'Requests', path: '/staff/requests' }, { id: 'inbox', label: 'Inbox', path: '/staff/inbox' }],
  guest_support: [{ id: 'today', label: 'Today', path: '/staff' }, { id: 'requests', label: 'Requests', path: '/staff/requests' }, { id: 'inbox', label: 'Inbox', path: '/staff/inbox' }, { id: 'issues', label: 'Problems', path: '/staff/issues' }],
  operations: [{ id: 'now', label: 'Now', path: '/staff/now' }, { id: 'turnovers', label: 'Turnovers', path: '/staff/turnovers' }, { id: 'checkins', label: 'Check-ins', path: '/staff/checkins' }, { id: 'issues', label: 'Problems', path: '/staff/issues' }],
  finance: [{ id: 'today', label: 'Today', path: '/staff' }, { id: 'money', label: 'Money', path: '/staff/money' }, { id: 'statements', label: 'Statements', path: '/staff/statements' }, { id: 'payouts', label: 'Payouts', path: '/staff/payouts' }],
  crew: [{ id: 'turnovers', label: 'Turnovers', path: '/staff/turnovers' }, { id: 'checkins', label: 'Check-ins', path: '/staff/checkins' }, { id: 'alerts', label: 'Alerts', path: '/staff/alerts' }]
};
