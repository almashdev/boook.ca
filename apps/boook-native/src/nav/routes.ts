// One table from a site address to a screen of the app: links in pages, emails, texts and phone alerts all use it (goto in
// router.ts, and the deep link config in App.tsx). Pure, so node --test opens every route in parity.json with it. A page the
// app does not know opens the native page reader; the website never opens in place of a screen.
import { FLOW_PATHS, screenFor } from './flows-paths.ts';
import { flowParams } from './router-params.ts';
import { resolveLink } from './content-links.ts';
import { accountPath, parseAccountLink, type AccountTarget } from '../screens/Account/logic.ts';
import { adminPageFor, adminPath } from '../screens/Admin/pages.ts';

/** A screen of the root stack with its params. `tab` names the tab that shows the same thing, when the person has it. */
export type To = { name: string; params?: Record<string, unknown>; tab?: string } | { external: string };
const UUID = /^[0-9a-f-]{36}$/;

export function routeFor(href: string | null | undefined): To | null {
  // the app's own scheme carries the same paths: boook://account/stays/BK-1
  const h = (href ?? '').trim().replace(/^https:\/\/www\.boook\.ca/i, 'https://boook.ca').replace(/^boook:\/\/\/?/i, '/').replace(/^exp\+?[a-z]*:\/\/[^/]*\/(--\/)?/i, '/');
  const t = resolveLink(h);
  if (!t) return null;
  if (t.screen === 'External') return { external: t.url };
  const [bare = '/', query = ''] = h.replace(/^https?:\/\/[^/]+/i, '').split('#')[0]!.split('?');
  const path = (`/${bare.replace(/^\/+|\/+$/g, '')}`) || '/';
  const s = path.split('/').filter(Boolean);
  if (path === '/' || path === '/app') return { name: 'Home', tab: 'Home' };
  if (path === '/book') return query ? { name: 'FlowsBook', params: flowParams('FlowsBook', `${path}?${query}`) } : { name: 'FlowsBook', tab: 'Places' }; // a search opens with its dates and guests set; the tab keeps its own
  if (path === '/owner/not-yet') return { name: 'Portal', params: { portal: 'owner', screen: 'home' }, tab: 'owner:home' };
  if (path === '/investor/sign-in') return { name: 'Portal', params: { portal: 'investor', screen: 'home' }, tab: 'investor:home' };
  if (path === '/break-glass') return { name: 'BreakGlass' };
  const account = parseAccountLink(path);
  if (account) {
    if (account.portal === 'guest' && account.screen === 'stay') return { name: 'Stay', params: { number: account.number, ...(account.at ? { at: account.at } : {}), ...(new URLSearchParams(query).get('tipped') ? { tipped: '1' } : {}) } };
    return { name: 'Portal', params: { ...account }, ...(account.portal === 'partner' || ('at' in account && account.at) ? {} : { tab: `${account.portal}:${account.screen}` }) };
  }
  if (s[0] === 'staff' && s[1] !== 'app-handoff') return { name: 'StaffPage', params: { path: query ? `${path}?${query}` : path }, ...(query ? {} : { tab: `staff:${path}` }) };
  if (s[0] === 'admin') { const a = adminPageFor(path); return a ? { name: 'AdminPage', params: a } : { name: 'StaffPage', params: { path: '/staff' } }; }
  if (s[0] === 'my-stay' && UUID.test(s[1] ?? '')) return { name: 'Portal', params: { portal: 'guest', screen: 'stays' }, tab: 'guest:stays' };
  const flow = screenFor(path);
  if (flow) return { name: flow, params: flowParams(flow, query ? `${path}?${query}` : path) };
  // files and one-off addresses the server answers by itself (a calendar file, a signed document) belong to the phone's browser
  if (s[0] === 'api' || path === '/staff/app-handoff' || s[0] === 'sso' || s[0] === 'account-link' || (s[0] === 'investor' && s[1] === 'file')) return { external: `https://boook.ca${path}${query ? `?${query}` : ''}` };
  return { name: 'Page', params: { path } };
}

/** The site address of a screen of the root stack: the other way round, for the bar's buttons (src/bar-map.ts). */
export function pathOf(name: string, params: Record<string, unknown> = {}): string {
  switch (name) {
    case 'Home': return '/';
    case 'BreakGlass': return '/break-glass';
    case 'Page': case 'StaffPage': return String(params.path ?? (name === 'Page' ? '/' : '/staff')).split('?')[0]!;
    case 'Stay': return accountPath({ portal: 'guest', screen: 'stay', ...params } as AccountTarget);
    case 'Portal': return accountPath({ portal: 'guest', screen: 'stays', ...params } as AccountTarget);
    case 'AdminPage': return adminPath(String(params.page ?? ''), params.arg as string | undefined);
    default: return `/${(FLOW_PATHS[name] ?? '').replace(/:(\w+)/g, (_, k: string) => String(params[k] ?? '-'))}`;
  }
}

/** Links the sign-in screens finish themselves: they must not also open a page. */
export const isSignInLink = (url: string): boolean => /\/account-link\/|staff-signin\?|admin-seo-connected|\/investor\/in\//.test(url);
