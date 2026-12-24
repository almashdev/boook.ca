import { screenFor } from './flows-paths';
import { flowParams } from './router-params';
import { resolveLink } from './content-links';
import { Linking } from 'react-native';

// The one in-app link router (REQ-094): an own path opens the matching native screen (flows, account, staff) or a
// native content Page. Pure helpers are exported for tests; the website is never opened in place of a screen.
type Nav = { navigate: (name: string, params?: object) => void };

export function goto(nav: Nav, href: string): void {
  const t = resolveLink(href);
  if (!t) return;
  if (t.screen === 'External') { Linking.openURL(t.url).catch(() => {}); return; }
  const path = t.screen === 'Page' ? t.path : t.screen === 'Place' ? `/book/${t.slug}` : null;
  const flow = path ? screenFor(path) : null;
  if (flow) return nav.navigate(flow, flowParams(flow, href.startsWith('/') || /^https?:/.test(href) ? href : `/${href}`));
  // a search with dates or guests opens the marketplace with them set; the tab keeps its own filters
  if (t.screen === 'Tab' && t.tab === 'Places' && href.includes('?')) return nav.navigate('FlowsBook', flowParams('FlowsBook', href));
  if (t.screen === 'Tab') return nav.navigate('Tabs', { screen: t.tab === 'Places' ? 'Places' : 'Stays' });
  if (t.screen === 'Stay') return nav.navigate('Stay', { number: t.number });
  if (t.screen === 'Page') return nav.navigate('Page', { path: t.path });
  nav.navigate('Tabs', { screen: 'Home' });
}
