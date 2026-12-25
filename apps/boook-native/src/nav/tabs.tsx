import { ScreenGuard } from '@almash/kit/native-app/problem';
import { useMemo, type ReactNode } from 'react';
import { View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { IconName } from '../icon-paths';
import { Icon, Sides, useTheme, useWide } from '../ui';
import { FlowsBookList } from '../screens/Flows/FlowsBookList';
import { ContentHome } from './content';
import { AccountScreen as Target } from './account';
import { StaffMenuTab, StaffPage } from './staff';
import { Account } from './more';
import { usePerson, type Person } from './person';
import { setTabsNow, type Nav } from './router';

// The tab bar: one bar, and its tabs belong to the side of BOOOK the person is on (guest, owner, staff role, investor,
// partner). On a tablet, in landscape or on an open foldable the same tabs stand on the left.
type Tab = { id: string; label: string; icon: IconName; render: () => ReactNode };
const STAFF_ICONS: Record<string, IconName> = { today: 'dashboard', now: 'dashboard', requests: 'stays', inbox: 'inbox', calendar: 'calendar', leads: 'people', issues: 'problem', turnovers: 'turnover', checkins: 'key', money: 'money', statements: 'receipt', payouts: 'wallet', alerts: 'bell' };

export function tabsFor(p: Person, nav: Nav): Tab[] {
  const at = (portal: 'guest' | 'owner' | 'investor', screen: string, label: string, icon: IconName): Tab => ({ id: `${portal}:${screen}`, label, icon, render: () => <Target target={{ portal, screen } as never} /> });
  const me: Tab = { id: 'Account', label: 'Account', icon: 'user', render: () => <Account /> };
  switch (p.mode) {
    case 'owner': return [at('owner', 'home', 'Overview', 'dashboard'), at('owner', 'stays', 'Stays', 'stays'), at('owner', 'statements', 'Statements', 'receipt'), at('owner', 'payouts', 'Payouts', 'wallet'), me];
    case 'investor': return [at('investor', 'home', 'Dashboard', 'dashboard'), at('investor', 'documents', 'Documents', 'file'), at('investor', 'updates', 'Updates', 'bell'), me];
    case 'partner': return [{ id: 'partner:page', label: 'Partner', icon: 'partner', render: () => (p.partner ? <Target target={{ portal: 'partner', id: p.partner.id, key: p.partner.key }} /> : null) }, me];
    case 'staff': return [...(p.staff?.tabs ?? []).map((t): Tab => ({ id: `staff:${t.path}`, label: t.label, icon: STAFF_ICONS[t.id] ?? 'tasks', render: () => <StaffPage path={t.path} /> })), { id: 'Menu', label: 'Menu', icon: 'menu', render: () => <StaffMenuTab /> }];
    default: return [
      { id: 'Home', label: 'Home', icon: 'home', render: () => <ContentHome navigation={nav} /> }, { id: 'Places', label: 'Book', icon: 'search', render: () => <FlowsBookList /> },
      at('guest', 'stays', 'Stays', 'stays'), ...(p.signedIn ? [at('guest', 'updates', 'Updates', 'bell')] : []), me];
  }
}

const T = createBottomTabNavigator<Record<string, undefined>>();
export function Tabs() {
  const p = usePerson(); const nav = useNavigation() as unknown as Nav;
  const { c } = useTheme(); const { wide } = useWide(); const { top, bottom, left, right } = useSafeAreaInsets();
  const list = useMemo(() => tabsFor(p, nav), [p, nav]);
  setTabsNow(list.map((t) => t.id));
  return (
    <T.Navigator key={`${p.mode}-${p.signedIn}`} backBehavior="firstRoute" screenOptions={{ headerShown: false, tabBarPosition: wide ? 'left' : 'bottom', tabBarVariant: wide ? 'material' : 'uikit', tabBarActiveBackgroundColor: 'transparent', tabBarLabelPosition: 'below-icon', tabBarHideOnKeyboard: true,
      tabBarActiveTintColor: c.text, tabBarInactiveTintColor: c.text2, tabBarStyle: { backgroundColor: c.card, borderColor: c.line, ...(wide ? { minWidth: 104 } : { height: 58 + bottom, paddingLeft: left, paddingRight: right }) }, tabBarLabelStyle: { fontSize: 11, lineHeight: 15, fontWeight: '600' }, sceneStyle: { backgroundColor: c.bg } }}>
      {list.map((t) => (
        <T.Screen key={t.id} name={t.id} options={{ title: t.label, tabBarIcon: ({ color, focused }) => <Icon name={t.icon} color={focused ? c.accentInk : color} weight={focused ? 2.4 : 2} /> }}>
          {() => <ScreenGuard><View style={{ flex: 1, paddingTop: top }}><Sides left={!wide}>{t.render()}</Sides></View></ScreenGuard>}
        </T.Screen>))}
    </T.Navigator>
  );
}
