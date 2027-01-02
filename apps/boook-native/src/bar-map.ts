import type { BarKey, BarMap, BarPlan } from '@almash/kit/native-app/bar-map';

// The buttons at the top of every screen, by tab and by page of the site (kit native-app/bar-map). bar-map.test.ts fails when a
// tab or a page of parity.json has no line here, so a new screen gets its buttons on purpose. What each button does is in
// nav/bar.tsx. A button that a person does not have now (nobody signed in, one side only) is left out by the kit.
// Staff have no Call: every Almash staff phone call starts from a record, on the shared line of the hub.
const MENU: BarKey[] = ['page', 'filter'];
/** A guest looking for a place: the chat, the list, their alerts, and the phone. */
const LOOK: BarPlan = { lead: ['portals'], main: ['create', 'chat', 'search', 'alerts', 'call'], more: [...MENU, 'account', 'help'] };
const GUEST: BarPlan = { lead: ['portals'], main: ['create', 'alerts', 'chat', 'call'], more: [...MENU, 'account', 'help'] };
const OWNER: BarPlan = { lead: ['portals'], main: ['create', 'alerts', 'chat', 'call'], more: [...MENU, 'account', 'help'] };
const PARTNER: BarPlan = { lead: ['portals'], main: ['chat', 'call'], more: [...MENU, 'account', 'help'] };
const INVESTOR: BarPlan = { lead: ['portals'], main: ['alerts'], more: [...MENU, 'account'] };
const STAFF: BarPlan = { lead: ['portals'], main: ['create', 'search', 'alerts'], more: [...MENU, 'help', 'problem'] };
/** Signing, paying, signing in and the prize game: nothing beside the way back leads away. */
const QUIET: BarPlan = { main: [], more: [...MENU, 'chat', 'call', 'help'] };

const PUBLIC = ['about', 'answers', 'boats', 'cancellation-policy', 'car-models', 'careers', 'cars', 'cars-for-rent', 'chauffeur', 'compare', 'faq', 'find', 'for', 'guide', 'gift-cards', 'guides', 'host', 'how-it-works', 'in', 'link-expired', 'notes', 'pick', 'privacy', 'q',
  'rentals', 'rewards', 'saved', 'services', 'stays', 'terms', 'account/house'];
const same = (paths: string[], plan: BarPlan): BarMap => Object.fromEntries(paths.map((p) => [p, plan]));
export const BAR: BarMap = {
  ...same(['Home', 'Places', '/', '/book', '/book/[slug]', ...PUBLIC.map((p) => `/${p}/*`)], LOOK),
  ...same(['guest:stays', 'guest:updates', '/account', '/account/listings/*', '/account/notifications', '/account/profile', '/account/rewards', '/account/stays/*', '/account/updates', '/contact', '/my-request/[token]', '/call/[token]'], GUEST),
  ...same(['owner:home', 'owner:stays', 'owner:statements', 'owner:payouts', '/owner', '/owner/documents', '/owner/not-yet', '/owner/payouts', '/owner/performance', '/owner/profile', '/owner/properties/*', '/owner/statements/*', '/owner/stays', '/owner/updates', '/owners/*', '/list-your-property',
    '/post-a-listing'], OWNER),
  ...same(['partner:page', '/partners/*'], PARTNER),
  ...same(['investor:home', 'investor:documents', 'investor:updates', '/investor/*'], INVESTOR),
  ...same(['staff:/staff', 'staff:/staff/alerts', 'staff:/staff/calendar', 'staff:/staff/checkins', 'staff:/staff/inbox', 'staff:/staff/issues', 'staff:/staff/leads', 'staff:/staff/money', 'staff:/staff/now', 'staff:/staff/payouts', 'staff:/staff/requests', 'staff:/staff/statements',
    'staff:/staff/turnovers', '/staff/*', '/admin/*'], STAFF),
  // on its own tab a button that leads there would do nothing
  Account: { lead: ['portals'], main: ['alerts', 'chat', 'call'], more: ['help'] },
  Menu: { lead: ['portals'], main: ['search', 'alerts'], more: ['help', 'problem'] },
  ...same(['/account/sign-in', '/offer/[token]', '/invoice/[token]', '/owner/agreements/[token]', '/owner/properties/[id]/sign', '/pay/*', '/play', '/unsubscribe', '/api/unsubscribe', '/claim/*', '/break-glass'], QUIET)
};

/** The place in the bar of a list's own button. */
const PLACE: Record<string, BarKey> = { new: 'create', filter: 'filter', unread: 'filter' };
export const placeOf = (id: string): BarKey => PLACE[id] ?? 'page';
