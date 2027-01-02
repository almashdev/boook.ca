// The "Stuck?" help map: for every portal page of the site (src/app), the guide section that explains it. The unit
// test fails when a portal page has no entry or a section is not in docs/guides/content. Public pages and the signing
// and payment steps are off: the prompt never shows there.
// Pure (no I/O): the unit tests run it in Node.

export type HelpPortal = 'staff' | 'admin' | 'crew' | 'owner' | 'guest';
export interface Help { portal: HelpPortal; guide: string; pattern: string; guideHref: string }

export const GUIDE_PATH: Record<HelpPortal, string> = { staff: '/staff/guide?portal=staff', admin: '/staff/guide?portal=admin', crew: '/staff/guide?portal=crew', owner: '/owners/guide', guest: '/guide' };

// /staff pages (the staff guide); a page an Admin or a crew member uses has its own guide below
export const STAFF: Record<string, string> = {
  '': 'today', search: 'today', 'no-access': 'getting-started', now: 'today', requests: 'requests', 'requests/[id]': 'requests', 'requests/new': 'requests', calendar: 'calendar', verify: 'guest-id', money: 'money', invoices: 'invoices',
  accounts: 'getting-started', agreements: 'getting-started', unanswered: 'leads', tasks: 'today', deposits: 'money', referrals: 'partners', supply: 'local', leads: 'leads', 'leads/[id]': 'leads', phone: 'leads', visitors: 'visitors', activity: 'today', alerts: 'today', bug: 'trouble', 'bug-reports': 'trouble', guide: 'getting-started', academy: 'getting-started',
  'academy/[slug]': 'getting-started', owners: 'owners', 'owners/[id]': 'owners', 'owners/listing/[id]': 'owners', approvals: 'money', statements: 'statements', 'statements/[id]': 'statements',
  payouts: 'statements', expenses: 'statements', partners: 'partners', documents: 'documents', 'documents/[id]': 'documents', issues: 'guest-care', 'issues/[id]': 'guest-care', inbox: 'inbox', 'inbox/[id]': 'inbox',
  maintenance: 'upkeep', reviews: 'upkeep', turnovers: 'upkeep', 'turnovers/[id]': 'upkeep', pay: 'pay', commissions: 'pay', payroll: 'pay', company: 'pay',
  tips: 'tips', social: 'tips', campaigns: 'tips', meetings: 'today', accounting: 'tips', agents: 'agents', 'house/[id]': 'guest-care', checkins: 'checkins', 'checkins/[id]': 'checkins', 'owners/onboarding': 'owners', 'data-checks': 'owners',
  daily: 'today', 'crew-plan': 'upkeep', supplies: 'upkeep', 'supplier-prices': 'supplier-prices', pricing: 'calendar', records: 'requests'
};
export const CREW: Record<string, string> = { turnovers: 'turnover', 'turnovers/[id]': 'turnover', checkins: 'checkin-visit', 'checkins/[id]': 'checkin-visit', alerts: 'getting-started', bug: 'trouble', 'bug-reports': 'trouble', guide: 'getting-started', academy: 'getting-started', 'academy/[slug]': 'getting-started', pay: 'getting-started', daily: 'getting-started', meetings: 'getting-started', 'crew-plan': 'turnover', supplies: 'turnover', agents: 'agents' };
export const ADMIN: Record<string, string> = {
  '': 'getting-started', agents: 'agents', listings: 'listings', 'listings/[id]': 'listings', taxes: 'taxes', payouts: 'payouts', seo: 'seo', settings: 'settings', staff: 'settings', health: 'trouble', 'self-healing': 'self-healing', 'reply-channels': 'reply-channels', lens: 'lens', logs: 'trouble', email: 'trouble',
  academy: 'academy', deck: 'getting-started', investors: 'academy', kpis: 'settings', rewards: 'settings', terms: 'terms'
};
export const OWNER: Record<string, string> = {
  '': 'account', properties: 'add', 'properties/new': 'add', 'properties/[id]': 'live', 'properties/[id]/sign': 'live', 'properties/[id]/guide': 'live', performance: 'money', 'not-yet': 'live', stays: 'stays', statements: 'money', 'statements/[id]': 'money', payouts: 'money',
  documents: 'agreement', updates: 'updates', profile: 'account', 'agreements/[token]': 'off'
};
export const GUEST: Record<string, string> = { '': 'account', 'stays/[number]': 'arrive', 'stays/[number]/guide': 'arrive', 'house/[id]': 'arrive', updates: 'account', rewards: 'rewards', notifications: 'notifications', listings: 'listings', 'listings/new': 'listings', 'listings/[id]': 'listings', profile: 'account', 'sign-in': 'off' };

/** The route pattern of a path inside a map: ids, numbers and tokens become their [name]. */
function match(map: Record<string, string>, rest: string): string | null {
  if (rest in map) return rest;
  const parts = rest.split('/');
  for (const k of Object.keys(map)) {
    const kp = k.split('/');
    if (kp.length === parts.length && kp.every((p, i) => p === parts[i] || /^\[[a-z]+\]$/.test(p))) return k;
  }
  return null;
}

/** The help for a path, or null where the prompt never shows (public pages, signing, payment, a page not in the map). */
export function helpFor(path: string, role?: string | null): Help | null {
  const p = path.replace(/\/+$/, '') || '/';
  const pick = (portal: HelpPortal, base: string, map: Record<string, string>): Help | null => {
    const rest = p === base ? '' : p.startsWith(`${base}/`) ? p.slice(base.length + 1) : null;
    if (rest === null) return null;
    const k = match(map, rest);
    if (k === null || map[k] === 'off') return null;
    return { portal, guide: map[k]!, pattern: `${base}${k ? `/${k}` : ''}`, guideHref: GUIDE_PATH[portal] };
  };
  if (p === '/staff' || p.startsWith('/staff/')) return role === 'crew' ? pick('crew', '/staff', CREW) : pick('staff', '/staff', STAFF);
  if (p === '/admin' || p.startsWith('/admin/')) return pick('admin', '/admin', ADMIN);
  if (p === '/owner' || p.startsWith('/owner/')) return pick('owner', '/owner', OWNER);
  if (p === '/account' || p.startsWith('/account/')) return pick('guest', '/account', GUEST);
  return null;
}
