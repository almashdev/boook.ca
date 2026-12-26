import type { IconName } from '../icon-paths.ts';

// The tabs of every side but staff's, whose tabs the server names by role (src/server/mobile/staff/access.ts, TABS). Pure data:
// tabs.tsx draws them, bar-map.test.ts checks that each has its buttons.
export type TabInfo = { id: string; label: string; icon: IconName; /** the name at the top, when it is not the tab's */ title?: string; /** only for a person who is signed in */ own?: true };
const me: TabInfo = { id: 'Account', label: 'Account', icon: 'user' };
export const SIDE_TABS: Record<'guest' | 'owner' | 'investor' | 'partner', TabInfo[]> = {
  guest: [{ id: 'Home', label: 'Home', icon: 'home', title: 'BOOOK' }, { id: 'Places', label: 'Book', icon: 'search' }, { id: 'guest:stays', label: 'Stays', icon: 'stays' }, { id: 'guest:updates', label: 'Updates', icon: 'bell', own: true }, me],
  owner: [{ id: 'owner:home', label: 'Overview', icon: 'dashboard' }, { id: 'owner:stays', label: 'Stays', icon: 'stays' }, { id: 'owner:statements', label: 'Statements', icon: 'receipt' }, { id: 'owner:payouts', label: 'Payouts', icon: 'wallet' }, me],
  investor: [{ id: 'investor:home', label: 'Dashboard', icon: 'dashboard' }, { id: 'investor:documents', label: 'Documents', icon: 'file' }, { id: 'investor:updates', label: 'Updates', icon: 'bell' }, me],
  partner: [{ id: 'partner:page', label: 'Partner', icon: 'partner' }, me]
};
export const STAFF_MENU: TabInfo = { id: 'Menu', label: 'Menu', icon: 'menu' };
