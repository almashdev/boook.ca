import { askRow } from '@almash/kit/native-app/row-first';
import { openOutside } from '../links';
import { routeFor } from './routes';

// The one in-app link router (REQ-094). A link to something that is one of the person's tabs switches to that tab; anything
// else goes on top, so Back returns to where the link was.
export type Nav = { navigate: (name: string, params?: object) => void; push?: (name: string, params?: object) => void; popTo?: (name: string, params?: object) => void };
let tabs = new Set<string>();
/** The tabs on the bar now (nav/tabs.tsx sets them). */
export const setTabsNow = (ids: string[]) => { tabs = new Set(ids); };

export function goto(nav: Nav, href: string, how: 'open' | 'return' = 'open'): void {
  askRow(href);   // an alert's ?on=<id>: the lists of that page begin with that row
  const t = routeFor(href);
  if (!t) return;
  if ('external' in t) { openOutside(t.external); return; }
  if (t.tab && tabs.has(t.tab)) return (nav.popTo ?? nav.navigate)('Tabs', { screen: t.tab });
  // after paying, the offer or the stay already open is shown again with its new state, not a second copy of it
  if (how === 'return' && nav.popTo) return nav.popTo(t.name, t.params);
  (nav.push ?? nav.navigate)(t.name, t.params);
}
