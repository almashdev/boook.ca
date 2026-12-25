import { useState, type ComponentType, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Portal } from '@almash/kit/native-app/PortalShell';
import { Button, Card, ListPage, P, useTheme, type AdminProps } from '../screens/Admin/kit';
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
import { adminTabs, ADMIN_PAGES, type PageKey } from '../screens/Admin/pages';
import { HIT, space } from '../theme';

// The Admin portal for PortalShell (role 'admin'): every /admin page of the site, grouped into five tabs. Opening a page
// from a tab pushes it with a Back button; a listing opens the editor. App.tsx adds `adminPortal` to its portals.
const SCREENS: Record<Exclude<PageKey, 'listing'>, ComponentType<AdminProps>> = {
  listings: Listings, payouts: Payouts, taxes: Taxes, rewards: Rewards, health: Health, seo: Seo, email: EmailLog, logs: Logs, 'self-healing': SelfHealing, 'reply-channels': ReplyChannels, lens: Lens,
  settings: Settings, terms: Terms, staff: Staff, agents: Agents, kpis: Kpis, academy: AcademySetup, investors: Investors, deck: DeckScreen
};
type Frame = { page: PageKey; arg?: string };

function Hub({ title, keys, open }: { title: string; keys: Array<Exclude<PageKey, 'listing'>>; open: (k: PageKey) => void }) {
  const { c } = useTheme();
  return (
    <ListPage title={title} searchable load={async () => ({ ok: true as const, data: keys })} emptyTitle="Nothing here"
      build={(ks, q) => ks.filter((k) => `${ADMIN_PAGES[k].title} ${ADMIN_PAGES[k].lead}`.toLowerCase().includes(q.trim().toLowerCase())).map((k) => ({ key: k, node: (
        <Pressable accessibilityRole="button" accessibilityLabel={ADMIN_PAGES[k].title} style={{ minHeight: HIT }} onPress={() => open(k)}>
          <Card><Text style={{ fontSize: 17, fontWeight: '700', color: c.text }}>{ADMIN_PAGES[k].title}</Text><P quiet>{ADMIN_PAGES[k].lead}</P></Card>
        </Pressable>) }))} />
  );
}

function AdminTab({ keys }: { keys: Array<Exclude<PageKey, 'listing'>> }) {
  const { c } = useTheme();
  const [stack, setStack] = useState<Frame[]>(keys.length === 1 ? [{ page: keys[0]! }] : []);
  const go = (page: string, arg?: string) => setStack((s) => [...s, { page: page as PageKey, arg }]);
  const top = stack[stack.length - 1];
  const props: AdminProps = { api: adminApi, go };
  let body: ReactNode;
  if (!top) body = <Hub title={keys.length ? ADMIN_PAGES[keys[0]!].group : 'Admin'} keys={keys} open={(k) => go(k)} />;
  else if (top.page === 'listing') body = <ListingEdit key={top.arg} {...props} id={top.arg ?? 'new'} />;
  else { const S = SCREENS[top.page]; body = <S key={`${top.page}`} {...props} />; }
  const canBack = stack.length > (keys.length === 1 ? 1 : 0);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {canBack ? <View style={{ paddingHorizontal: space.l, paddingTop: space.s }}><Button kind="quiet" title="Back" onPress={() => setStack((s) => s.slice(0, -1))} /></View> : null}
      <View style={{ flex: 1 }}>{body}</View>
    </View>
  );
}

export const adminPortal: Portal = {
  id: 'admin', label: 'Admin', role: 'admin',
  tabs: adminTabs.map((t) => ({ id: t.id, label: t.label, render: () => <AdminTab key={t.id} keys={t.keys} /> }))
};

/** The emergency sign-in screen (/break-glass). App.tsx shows it from the staff sign-in; the token goes to the Keychain. */
export const AdminBreakGlass = ({ onSignedIn, toStaffSignIn }: { onSignedIn: () => void; toStaffSignIn: () => void }) =>
  <BreakGlass api={adminApi} setToken={setAdminToken} onSignedIn={onSignedIn} toStaffSignIn={toStaffSignIn} />;

export { ADMIN_LINKS } from '../screens/Admin/pages';
