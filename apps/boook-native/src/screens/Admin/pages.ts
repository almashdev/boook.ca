// The Admin portal's pages: their names, the site's own lead words for the menu, the tab each sits in, and the site
// paths that open them (deep links, and the parity map). Pure data, shared by the portal and the tests.
export type PageKey = 'listings' | 'listing' | 'payouts' | 'taxes' | 'rewards' | 'health' | 'seo' | 'email' | 'logs' | 'self-healing' | 'reply-channels' | 'lens' | 'settings' | 'terms' | 'staff' | 'agents' | 'kpis' | 'academy' | 'investors' | 'deck';
type Menu = Exclude<PageKey, 'listing'>;
export const ADMIN_PAGES: Record<Menu, { title: string; lead: string; group: string }> = {
  listings: { title: 'Listings', lead: 'Every listing: add one, change prices, photos, owner and calendars.', group: 'Listings' },
  payouts: { title: 'Payouts', lead: "Verify an owner's bank account, then approve each payout.", group: 'Money' },
  taxes: { title: 'Taxes', lead: 'Tax rules by city. Changes apply to new offers only.', group: 'Money' },
  rewards: { title: 'Rewards', lead: 'Tiers, ways to earn, members and every movement of points.', group: 'Money' },
  health: { title: 'Site health', lead: 'What the site checks about itself, owner steps and staff reports.', group: 'Site' },
  seo: { title: 'SEO', lead: 'Cities, city facts, indexed place pages and Search Console.', group: 'Site' },
  email: { title: 'Email log', lead: 'Every email queued and sent, without addresses or bodies.', group: 'Site' },
  logs: { title: 'Logs', lead: 'Every sign-in and every change, newest first.', group: 'Site' },
  'self-healing': { title: 'Self-healing', lead: 'What the site fixed by itself, what it could not, and the fix library.', group: 'Site' },
  lens: { title: 'Lens', lead: 'Where people click and get stuck on the public pages, and visits from AI answer engines.', group: 'Site' },
  'reply-channels': { title: 'Reply channels', lead: 'Each way customers write to us, and any message waiting too long for a reply.', group: 'Site' },
  settings: { title: 'Settings', lead: 'Prices, fees, limits and wording, and how staff emails reach you.', group: 'Site' },
  terms: { title: 'Terms updates', lead: 'Tell people the terms changed. Each person confirms with one click.', group: 'Site' },
  staff: { title: 'Staff', lead: 'People, roles and pay terms.', group: 'Team' },
  agents: { title: 'Agents', lead: 'The agent of each staff role: ask it, switch it, and see what it did.', group: 'Team' },
  kpis: { title: 'Team KPIs', lead: "Each person's week against their role's targets.", group: 'Team' },
  academy: { title: 'Academy setup', lead: 'Pass mark, gate, progress, lessons and quizzes.', group: 'Team' },
  investors: { title: 'Investors', lead: 'Investor documents with their versions, and the people let in.', group: 'Investors' },
  deck: { title: 'Investor deck', lead: 'The slides and the updates written from the release notes.', group: 'Investors' }
};
/** Site path (as in src/app) to the page it opens in the app. A listing id opens the editor. */
export const ADMIN_LINKS: Record<string, PageKey> = {
  '/admin': 'listings', '/admin/listings': 'listings', '/admin/listings/[id]': 'listing', '/admin/payouts': 'payouts', '/admin/taxes': 'taxes', '/admin/rewards': 'rewards', '/admin/health': 'health', '/admin/seo': 'seo',
  '/admin/email': 'email', '/admin/logs': 'logs', '/admin/self-healing': 'self-healing', '/admin/reply-channels': 'reply-channels', '/admin/lens': 'lens', '/admin/settings': 'settings', '/admin/terms': 'terms', '/admin/staff': 'staff', '/admin/agents': 'agents', '/admin/kpis': 'kpis',
  '/admin/academy': 'academy', '/admin/investors': 'investors', '/admin/deck': 'deck'
};
/** The site path of an Admin page. */
export const adminPath = (page: string, arg?: string): string => (page === 'listing' ? `/admin/listings/${arg ?? 'new'}` : Object.keys(ADMIN_LINKS).find((p) => p !== '/admin' && ADMIN_LINKS[p] === page) ?? '/admin/listings');
/** The Admin page of a site path, with the listing id for the editor. Null when it is not one. */
export function adminPageFor(path: string): { page: PageKey; arg?: string } | null {
  const clean = path.split('?')[0]!.replace(/(.)\/+$/, '$1');
  if (ADMIN_LINKS[clean]) return { page: ADMIN_LINKS[clean]! };
  const m = /^\/admin\/listings\/([0-9a-f-]{36}|new)$/.exec(clean);
  return m ? { page: 'listing', arg: m[1]! } : null;
}
