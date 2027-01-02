import { useEffect, useState, type ReactNode } from 'react';
import { BarProvider, type BarItem } from '@almash/kit/native-app/bar';
import type { BarAt } from '@almash/kit/native-app/bar-map';
import { BAR } from '../bar-map';
import { flows } from '../screens/Flows/flowsApi';
import { useSiteChat } from './chat';
import { MODE_WORDS, type Mode } from './modes';
import { usePerson } from './person';
import { goto, type Nav } from './router';

// What the buttons at the top of every screen do, for the side of BOOOK the person is on. Which screen has which is in ../bar-map.ts.
const ALERTS: Partial<Record<Mode, string>> = { guest: '/account/updates', owner: '/owner/updates', investor: '/investor/updates', staff: '/staff/alerts' };
const HELP: Partial<Record<Mode, string>> = { guest: '/faq', owner: '/owners/guide', partner: '/partners/guide', staff: '/staff/guide' };

/** `here`: the screen in front, for a problem report. */
export function AppBar({ nav, back, canGoBack, here, children }: { nav: Nav; back: () => void; canGoBack: () => boolean; here: () => string; children: ReactNode }) {
  const p = usePerson(), staff = p.mode === 'staff';
  const [phone, setPhone] = useState<string | null>(null), [talks, setTalks] = useState(false);
  const chat = useSiteChat(talks && !staff && p.mode !== 'investor');
  useEffect(() => { let on = true; flows.site().then((r) => { if (on && r.ok) { setPhone(r.data.phone); setTalks(!!r.data.chat); } }).catch(() => {}); return () => { on = false; }; }, [p.mode]);
  const buttons = (at: BarAt): Record<string, BarItem | null> => {
    const path = 'path' in at ? at.path.split('?')[0]! : null, tab = 'tab' in at ? at.tab : null;
    /** A button that opens a page, and none on that page itself. */
    const to = (href: string | null | undefined, item: BarItem, own?: string): BarItem | null => (!href || path === href || (tab !== null && (tab === `staff:${href}` || tab === own)) ? null : { ...item, onPress: () => goto(nav, href) });
    const crew = p.staff?.role === 'crew', others = p.modes.filter((m) => m !== p.mode);
    return {
      chat: chat.button(path),
      alerts: to(p.mode === 'guest' && !p.signedIn ? null : ALERTS[p.mode], { label: staff ? 'Alerts' : 'Updates' }, `${p.mode}:updates`),
      search: staff ? to(crew ? null : '/staff/search', { label: 'Search stays, guests and places' }) : to('/book', { label: 'Find a place' }, 'Places'),
      help: to(HELP[p.mode], { label: staff ? 'Guide' : p.mode === 'guest' ? 'Questions and answers' : 'Guide' }),
      account: tab === null ? { label: staff ? 'Menu' : 'Account', onPress: () => (nav.popTo ?? nav.navigate)('Tabs', { screen: staff ? 'Menu' : 'Account' }) } : null,
      problem: staff && path !== '/staff/bug' ? { label: 'Report a problem', sf: 'ladybug', icon: 'notes', onPress: () => goto(nav, `/staff/bug?page=${encodeURIComponent(path ?? here())}`) } : null,
      portals: others.length ? { label: 'Switch to', items: others.map((m) => ({ label: MODE_WORDS[m], onPress: () => p.setMode(m) })) } : null
    };
  };
  return <BarProvider bar={{ map: BAR, buttons, phone: staff ? null : phone, back, canGoBack, home: () => (nav.popTo ?? nav.navigate)('Tabs') }}>{children}{chat.panel}</BarProvider>;
}
