import type { ComponentType } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { AdminProps } from '../screens/Admin/kit';
import { Listings } from '../screens/Admin/AdminListings';
import { ListingEdit } from '../screens/Admin/AdminListingEdit';
import { Logs } from '../screens/Admin/AdminLogs';
import { EmailLog } from '../screens/Admin/AdminEmailLog';
import { Terms } from '../screens/Admin/AdminTerms';
import { Rewards } from '../screens/Admin/AdminRewards';
import { Payouts } from '../screens/Admin/AdminPayouts';
import { Taxes } from '../screens/Admin/AdminTaxes';
import { Health } from '../screens/Admin/AdminHealth';
import { Seo } from '../screens/Admin/AdminSeo';
import { Settings } from '../screens/Admin/AdminSettings';
import { SelfHealing } from '../screens/Admin/AdminSelfHealing';
import { ReplyChannels } from '../screens/Admin/AdminReplyChannels';
import { Lens } from '../screens/Admin/AdminLens';
import { Staff } from '../screens/Admin/AdminStaff';
import { Agents } from '../screens/Admin/AdminAgents';
import { Kpis } from '../screens/Admin/AdminKpis';
import { AcademySetup } from '../screens/Admin/AdminAcademy';
import { Investors } from '../screens/Admin/AdminInvestors';
import { DeckScreen } from '../screens/Admin/AdminDeck';
import { BreakGlass } from '../screens/Admin/AdminBreakGlass';
import { adminApi, setAdminToken } from '../screens/Admin/session';
import { ADMIN_LINKS, type PageKey } from '../screens/Admin/pages';
import { StaffGate } from './staff';
import { usePerson } from './person';
import { goto, type Nav } from './router';

// Every /admin page of the site (ADMIN_LINKS in screens/Admin/pages.ts names them, screens/Staff/menu.ts puts them in the menu).
// A new page needs its key there and one entry here.
const SCREENS: Record<Exclude<PageKey, 'listing'>, ComponentType<AdminProps>> = {
  listings: Listings, payouts: Payouts, taxes: Taxes, rewards: Rewards, health: Health, seo: Seo, email: EmailLog, logs: Logs, 'self-healing': SelfHealing, 'reply-channels': ReplyChannels, lens: Lens,
  settings: Settings, terms: Terms, staff: Staff, agents: Agents, kpis: Kpis, academy: AcademySetup, investors: Investors, deck: DeckScreen
};
const pathOf = (page: string, arg?: string) => (page === 'listing' ? `/admin/listings/${arg ?? 'new'}` : Object.keys(ADMIN_LINKS).find((p) => p !== '/admin' && ADMIN_LINKS[p] === page) ?? '/admin/listings');

export function AdminPage({ page, arg }: { page: PageKey; arg?: string }) {
  const nav = useNavigation() as unknown as Nav;
  const props: AdminProps = { api: adminApi, go: (to, id) => goto(nav, pathOf(to, id)) };
  return (
    <StaffGate>{() => {
      if (page === 'listing') return <ListingEdit {...props} id={arg ?? 'new'} />;
      const S = SCREENS[page];
      return <S {...props} />;
    }}</StaffGate>
  );
}

/** The emergency sign-in (/break-glass). The token goes to the Keychain like any staff session. */
export function BreakGlassPage() {
  const nav = useNavigation() as unknown as Nav; const p = usePerson();
  return <BreakGlass api={adminApi} setToken={setAdminToken} onSignedIn={() => { p.refresh('staff').then(() => nav.navigate('Tabs')); }} toStaffSignIn={() => goto(nav, '/staff')} />;
}
