// Every screen each kind of person can open, from the app's own lists: parity.json (every page of the site), the roles of the
// staff pages and the tabs. The walk in a browser and the look on a Simulator (scripts/sim) both open exactly this list.
import { readFileSync } from 'node:fs';
import { allowed, matchPage, TABS } from '../../../../src/server/mobile/staff/access.ts';

const read = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const parity = Object.entries(read('../../parity.json')).filter(([, screen]) => !screen.startsWith('none')).map(([p]) => p);
const STAFF = Object.keys(TABS);
const WHO = (p) => p.startsWith('/admin') || p === '/break-glass' ? ['admin'] : p.startsWith('/staff') ? STAFF.filter((r) => ((m) => m && allowed(m.rule, r))(matchPage(p.replace('[id]', 'x').replace('[slug]', 'x')))) : p.startsWith('/owner/') || p === '/owner' ? ['owner'] : p.startsWith('/investor') ? ['investor'] : p.startsWith('/partners/portal') ? ['partner'] : p.startsWith('/account') || p.startsWith('/my-request') || p.startsWith('/offer') || p.startsWith('/pay/') ? ['guest'] : ['visitor'];
/** What a person without that session sees at the same address: the sign-in screens, and the page for a guest who has no property. */
const DOORS = { visitor: ['/account/sign-in', '/staff', '/investor', '/owner'], guest: ['/owner'] };
/** The names of the tabs (src/nav/tabs.tsx, tabsFor). */
const BARS = { visitor: ['Home', 'Places', 'guest:stays', 'Account'], guest: ['Home', 'Places', 'guest:stays', 'guest:updates', 'Account'], owner: ['owner:home', 'owner:stays', 'owner:statements', 'owner:payouts', 'Account'], investor: ['investor:home', 'investor:documents', 'investor:updates', 'Account'], partner: ['partner:page', 'Account'] };
export const tabsOf = (who) => BARS[who] ?? [...TABS[who].map((t) => `staff:${t.path}`), 'Menu'];

/** A real address for each route with a blank in it, from the seeded database (run fill of lib.mjs first). */
function examples(w, who, store) {
  const i = w.id, one = (q) => w.sql(q), at = (base, id) => id && `${base}/${id}`, pk = store['boook.partner'] && JSON.parse(store['boook.partner']);
  const payment = one('select id from app.payment order by created_at limit 1'), offer = `?offer=${i.offer}`;
  return {
    '/account/stays/[number]/guide': i.stay && `/account/stays/${i.stay}/guide`, '/staff/house/[id]': at('/staff/house', i.listing), '/owner/properties/[id]/guide': `/owner/properties/${i.property}/guide`, '/account/house/[id]': at('/account/house', i.listing), '/account/stays/[number]': at('/account/stays', i.stay), '/admin/listings/[id]': at('/admin/listings', i.listing), '/book/[slug]': at('/book', i.slug),
    '/my-request/[token]': at('/my-request', i.request), '/call/[token]': at('/call', i.call), '/offer/[token]': at('/offer', i.offer), '/invoice/[token]': at('/invoice', one(`select token from app.invoice where status = 'sent' order by created_at limit 1`)), '/owner/agreements/[token]': at('/owner/agreements', i.agreement), '/owner/properties/[id]': at('/owner/properties', i.property), '/owner/properties/[id]/sign': `/owner/properties/${i.property}/sign`,
    '/owner/statements/[id]': at('/owner/statements', i.statement), '/pay/card/[id]': payment && `/pay/card/${payment}${offer}`, '/pay/test/[id]': payment && `/pay/test/${payment}${offer}`, '/staff/checkins/[id]': at('/staff/checkins', i.visit), '/staff/requests/[id]': at('/staff/requests', i.booking), '/staff/inbox/[id]': at('/staff/inbox', i.thread),
    '/staff/issues/[id]': at('/staff/issues', i.issue), '/staff/leads/[id]': at('/staff/leads', i.lead), '/staff/owners/[id]': at('/staff/owners', i.owner), '/staff/owners/listing/[id]': at('/staff/owners/listing', i.property), '/staff/statements/[id]': at('/staff/statements', i.statement), '/staff/turnovers/[id]': at('/staff/turnovers', i.turnover),
    '/staff/documents/[id]': at('/staff/documents', one(`select id from app.sign_doc where desk = '${who === 'admin' ? 'sales' : who}' order by created_at desc limit 1`)), '/staff/academy/[slug]': `/staff/academy/${who === 'crew' ? 'crew-basics' : 'portal-basics'}`, '/partners/portal/[id]/[key]': pk && `/partners/portal/${pk.id}/${pk.key}`,
    '/account/listings/[id]': at('/account/listings', one(`select i.id from app.supply_item i join app.supply_business b on b.id = i.business_id where b.source_id = 'demo-pine'`)), '/find/b/[slug]': at('/find/b', one(`select slug from app.supply_business where source_id = 'demo-dock'`)),
    '/claim/[token]': at('/claim', who === 'visitor' && one(`select app.supply_link_new(id, 'boss@demo-dock.example.test', interval '1 day') from app.supply_business where source_id = 'demo-dock'`)), '/notes/[slug]': at('/notes', one(`select slug from app.note_post where status = 'published' limit 1`)),
    ...read('./examples.json')
  };
}
/** [{ route, url }] for one person; url is null when the seed has no example. `tabs`: the tabs of the bar too, after the first. */
export function screensOf(w, who, store) {
  const real = examples(w, who, store);
  return [...tabsOf(who).slice(1).map((t) => ({ route: `tab ${t}`, url: `/tab/${encodeURIComponent(t)}` })),
    ...parity.filter((p) => WHO(p).includes(who)).concat(DOORS[who] ?? []).filter((p, n, all) => all.indexOf(p) === n).map((route) => ({ route, url: route.includes('[') ? real[route] || null : route }))];
}
/** Pages the app itself leads this person to (its staff menu, the Account tab) that the list above does not open. Empty, or the look would miss them. */
export function missing(who, list, menu) {
  const has = new Set(list.map((x) => x.route)), known = new Set(parity);
  const links = [...readFileSync(new URL('../../src/nav/more.tsx', import.meta.url), 'utf8').matchAll(/\['[^']+', '(\/[a-z0-9/-]*)'\]/g)].map((m) => m[1]);
  const admin = [...readFileSync(new URL('../../src/screens/Admin/pages.ts', import.meta.url), 'utf8').matchAll(/'(\/admin[a-z/-]*)'/g)].map((m) => m[1]);
  return [...menu, ...(who === 'admin' ? admin : [])].filter((p) => !has.has(p)).concat(links.filter((p) => !known.has(p)));
}
