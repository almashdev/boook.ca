import { ScreenGuard } from '@almash/kit/native-app/problem';
import { useMemo, type ReactNode } from 'react';
import { BarFrame } from '@almash/kit/native-app/bar';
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
import { SIDE_TABS, STAFF_MENU, type TabInfo } from './tab-list';
import { setTabsNow, type Nav } from './router';

// The tab bar: one bar, and its tabs belong to the side of BOOOK the person is on (guest, owner, staff role, investor,
// partner). On a tablet, in landscape or on an open foldable the same tabs stand on the left. The names are in tab-list.ts.
type Tab = TabInfo & { render: () => ReactNode };
const STAFF_ICONS: Record<string, IconName> = { today: 'dashboard', now: 'dashboard', requests: 'stays', inbox: 'inbox', calendar: 'calendar', leads: 'people', issues: 'problem', turnovers: 'turnover', checkins: 'key', money: 'money', statements: 'receipt', payouts: 'wallet', alerts: 'bell' };

export function tabsFor(p: Person, nav: Nav): Tab[] {
  if (p.mode === 'staff') return [...(p.staff?.tabs ?? []).map((t): Tab => ({ id: `staff:${t.path}`, label: t.label, icon: STAFF_ICONS[t.id] ?? 'tasks', render: () => <StaffPage path={t.path} /> })), { ...STAFF_MENU, render: () => <StaffMenuTab /> }];
  const draw = (id: string): ReactNode => {
    if (id === 'Home') return <ContentHome navigation={nav} />;
    if (id === 'Places') return <FlowsBookList />;
    if (id === 'Account') return <Account />;
    if (id === 'partner:page') return p.partner ? <Target target={{ portal: 'partner', id: p.partner.id, key: p.partner.key }} /> : null;
    const [portal, screen] = id.split(':');
    return <Target target={{ portal, screen } as never} />;
  };
  return SIDE_TABS[p.mode].filter((t) => !t.own || p.signedIn).map((t) => ({ ...t, render: () => draw(t.id) }));
}

const T = createBottomTabNavigator<Record<string, undefined>>();
export function Tabs() {
  const p = usePerson(); const nav = useNavigation() as unknown as Nav;
  const { c } = useTheme(); const { wide } = useWide(); const { bottom, left, right } = useSafeAreaInsets();
  const list = useMemo(() => tabsFor(p, nav), [p, nav]);
  setTabsNow(list.map((t) => t.id));
  return (
    <T.Navigator key={`${p.mode}-${p.signedIn}`} backBehavior="firstRoute" screenOptions={{ headerShown: false, tabBarPosition: wide ? 'left' : 'bottom', tabBarVariant: wide ? 'material' : 'uikit', tabBarActiveBackgroundColor: 'transparent', tabBarLabelPosition: 'below-icon', tabBarHideOnKeyboard: true,
      tabBarActiveTintColor: c.text, tabBarInactiveTintColor: c.text2, tabBarStyle: { backgroundColor: c.card, borderColor: c.line, ...(wide ? { minWidth: 104 } : { height: 58 + bottom, paddingLeft: left, paddingRight: right }) }, tabBarLabelStyle: { fontSize: 11, lineHeight: 15, fontWeight: '600' }, sceneStyle: { backgroundColor: c.bg } }}>
      {list.map((t) => (
        <T.Screen key={t.id} name={t.id} options={{ title: t.label, tabBarIcon: ({ color, focused }) => <Icon name={t.icon} color={focused ? c.accentInk : color} weight={focused ? 2.4 : 2} /> }}>
          {() => <Sides left={!wide}><BarFrame at={{ tab: t.id }} title={t.title ?? t.label}><ScreenGuard>{t.render()}</ScreenGuard></BarFrame></Sides>}
        </T.Screen>))}
    </T.Navigator>
  );
}
