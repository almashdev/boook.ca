// The in-app link router for the content slice: maps a link found in a page (an own path, or an outside address) to a
// native screen. Pure code (no React Native import) so it runs under node --test. An unknown own path opens a Page
// screen with that path; the website is never opened in place of a screen.
export type Tab = 'Places' | 'Stays' | 'Updates' | 'Settings';
export type Target =
  | { screen: 'Home' }
  | { screen: 'Page'; path: string }
  | { screen: 'Place'; slug: string }
  | { screen: 'Stay'; number: string }
  | { screen: 'Tab'; tab: Tab }
  | { screen: 'External'; url: string };

const TABS: Record<string, Tab> = { '/book': 'Places', '/account': 'Stays', '/account/updates': 'Updates', '/account/notifications': 'Settings' };
/** Other slices may add their own screens here (a longer prefix wins). */
export const extraTargets: Array<{ prefix: string; to: (path: string) => Target | null }> = [];

export function resolveLink(href: string | null | undefined, site = 'https://boook.ca'): Target | null {
  const h = (href ?? '').trim();
  if (!h) return null;
  if (/^(mailto|tel|sms):/i.test(h)) return { screen: 'External', url: h };
  let path = h;
  if (/^https?:\/\//i.test(h)) {
    try { const u = new URL(h); if (u.origin !== site) return u.protocol === 'https:' ? { screen: 'External', url: h } : null; path = u.pathname; } catch { return null; }
  }
  if (!path.startsWith('/') || path.startsWith('//')) return null;
  path = path.split('#')[0]!.split('?')[0]!.replace(/(.)\/$/, '$1');
  for (const x of [...extraTargets].sort((a, b) => b.prefix.length - a.prefix.length)) if (path === x.prefix || path.startsWith(`${x.prefix}/`)) { const t = x.to(path); if (t) return t; }
  if (path === '/') return { screen: 'Home' };
  if (TABS[path]) return { screen: 'Tab', tab: TABS[path]! };
  let m = /^\/book\/([A-Za-z0-9-]+)$/.exec(path);
  if (m) return { screen: 'Place', slug: m[1]! };
  m = /^\/account\/stays\/([A-Za-z0-9-]+)$/.exec(path);
  if (m) return { screen: 'Stay', number: m[1]! };
  return { screen: 'Page', path };
}
