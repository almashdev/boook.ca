import { Linking } from 'react-native';
import { HomeScreen } from '../screens/Content/HomeScreen';
import { PageScreen } from '../screens/Content/PageScreen';
import { resolveLink, type Target } from './content-links';

// What App.tsx needs from the content slice (registered as stack screens "Home" and "Page", params { path }).
// `open(nav, href)` is the in-app link router: it opens a native screen, or a Page for a content path; the website is never opened.
type Nav = { navigate: (name: string, params?: object) => void };
export function open(nav: Nav, href: string): void {
  const t: Target | null = resolveLink(href);
  if (!t) return;
  if (t.screen === 'External') { Linking.openURL(t.url).catch(() => {}); return; }
  if (t.screen === 'Tab') nav.navigate('Tabs', { screen: t.tab });
  else if (t.screen === 'Place') nav.navigate('Place', { slug: t.slug });
  else if (t.screen === 'Stay') nav.navigate('Stay', { number: t.number });
  else if (t.screen === 'Page') nav.navigate('Page', { path: t.path });
  else nav.navigate('Home');
}
export const ContentHome = ({ navigation }: { navigation: Nav }) => <HomeScreen go={(h) => open(navigation, h)} />;
export const ContentPage = ({ route, navigation }: { route: { params: { path: string } }; navigation: Nav }) => <PageScreen path={route.params.path} go={(h) => open(navigation, h)} />;
/** Deep links: a universal link to any content path of boook.ca opens its Page screen (use as `getStateFromPath` fallback). */
export function pageParamsFromUrl(url: string): { path: string } | null { const t = resolveLink(url); return t?.screen === 'Page' ? { path: t.path } : null; }
