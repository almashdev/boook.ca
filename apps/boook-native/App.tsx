import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { NavigationContainer, DefaultTheme, DarkTheme, useNavigationContainerRef, type LinkingOptions, type NavigatorScreenParams } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import { ThemeProvider } from '@almash/kit/native-app/theme';
import { ScreenGuard } from '@almash/kit/native-app/problem';
import { useTheme, Screen, H1, Button, Skeleton } from './src/ui';
import { api, getToken, onSignIn, setToken, takeNext, unlock } from './src/session';
import { refreshAlerts } from './src/push';
import { SignIn } from './src/screens/SignIn';
import { ContentHome, ContentPage } from './src/nav/content';
import { FLOW_SCREENS, FLOW_LINKS } from './src/nav/flows';
import { AccountShell, AccountStay } from './src/nav/account';
import { StaffEntry } from './src/nav/staff';
import { goto } from './src/nav/router';
import { FlowsBookList } from './src/screens/Flows/FlowsBookList';
import { BRAND, SITE, STORE_URL } from './src/theme';

type TabList = { Home: undefined; Places: undefined; Stays: undefined; Staff: undefined };
type Stack = { Tabs: NavigatorScreenParams<TabList> | undefined; Page: { path: string }; Stay: { number: string }; Place: { slug: string } } & Record<string, object | undefined>;
const S = createNativeStackNavigator<Stack>();
const T = createBottomTabNavigator<TabList>();
// Links from emails and texts (universal links and app links on boook.ca) open the matching native screen.
const flowScreens = Object.fromEntries(Object.keys(FLOW_LINKS).map((k) => [k, FLOW_LINKS[k]!]));
const linking: LinkingOptions<Stack> = { prefixes: [SITE, 'boook://', Linking.createURL('/')], config: { screens: { ...flowScreens, Stay: 'account/stays/:number', Tabs: { screens: { Home: '', Places: 'book-list', Stays: 'account' } } } } as never };

function AccountTab({ signedOut, navigation }: { signedOut: () => void; navigation: { navigate: (n: string, p?: object) => void } }) {
  const ext = useMemo(() => ({ offer: (token: string) => navigation.navigate('FlowsOffer', { token }), open: (path: string) => goto(navigation, path), find: () => navigation.navigate('Tabs', { screen: 'Places' }) }), [navigation]);
  return <AccountShell ext={ext} signedOut={signedOut} links={false} />;
}

function Main({ signedIn, signedOut, refresh, link }: { signedIn: boolean; signedOut: () => void; refresh: () => void; link: string | null }) {
  const { c } = useTheme();
  const nav = useNavigationContainerRef<Stack>();
  // after a sign-in: the page that asked for it
  const onward = useCallback(() => { const to = signedIn && nav.isReady() ? takeNext() : null; if (to) goto(nav as unknown as Parameters<typeof goto>[0], to); }, [nav, signedIn]);
  useEffect(onward, [onward]);
  const base = c.bg === BRAND.dark.bg ? DarkTheme : DefaultTheme;
  return (
    <NavigationContainer ref={nav} onReady={onward} linking={linking} theme={{ ...base, colors: { ...base.colors, primary: c.ink, background: c.bg, card: c.card, text: c.text, border: c.line } }}>
      <S.Navigator screenLayout={({ children }) => <ScreenGuard>{children}</ScreenGuard>}>
        <S.Screen name="Tabs" options={{ headerShown: false }}>{({ navigation }) => (
          <T.Navigator screenLayout={({ children }) => <ScreenGuard>{children}</ScreenGuard>} screenOptions={{ tabBarActiveTintColor: c.ink, tabBarLabelStyle: { fontSize: 12 } }}>
            <T.Screen name="Home" options={{ title: 'Home', headerShown: false }}>{() => <ContentHome navigation={navigation} />}</T.Screen>
            <T.Screen name="Places" options={{ title: 'Book' }} component={FlowsBookList} />
            <T.Screen name="Stays" options={{ title: 'Account', headerShown: false }}>{() => signedIn ? <AccountTab navigation={navigation} signedOut={signedOut} /> : <SignIn onDone={refresh} link={link} />}</T.Screen>
            <T.Screen name="Staff" options={{ title: 'Staff' }}>{() => <StaffEntry />}</T.Screen>
          </T.Navigator>
        )}</S.Screen>
        <S.Screen name="Page" options={{ title: '' }}>{(p) => <ContentPage route={p.route} navigation={p.navigation} />}</S.Screen>
        <S.Screen name="Stay" options={{ title: 'Your stay' }}>{({ route }) => <AccountStay number={route.params.number} />}</S.Screen>
        {FLOW_SCREENS.map((f) => <S.Screen key={f.name} name={f.name as never} options={{ title: f.title }} component={f.component as never} />)}
        <S.Screen name="Place" options={{ title: '' }}>{({ route, navigation }) => { navigation.replace('FlowsPlace' as never, { slug: route.params.slug } as never); return null; }}</S.Screen>
      </S.Navigator>
    </NavigationContainer>
  );
}

function Root() {
  const [state, setState] = useState<'loading' | 'out' | 'locked' | 'in' | 'update'>('loading');
  const [link, setLink] = useState<string | null>(null);
  const check = useCallback(async () => {
    const m = await api.meta();
    if (!m.ok && m.code === 'update_app') return setState('update');
    if (!(await getToken())) {
      // opened from the emailed sign-in link
      const first = await Linking.getInitialURL();
      if (first && first.includes('/account-link/')) setLink(first);
      return setState('out');
    }
    if (!(await unlock())) return setState('locked');
    const me = await api.me();
    if (!me.ok && me.code === 'auth') { await setToken(null); return setState('out'); }
    setState('in'); refreshAlerts().catch(() => {});
  }, []);
  useEffect(() => { Promise.resolve().then(check); onSignIn(check); return () => onSignIn(null); }, [check]);
  // coming back to the app asks for Face ID or fingerprint again, when it is on
  useEffect(() => {
    if (state !== 'in') return;
    const s = AppState.addEventListener('change', (a) => { if (a === 'active') unlock().then((ok) => { if (!ok) setState('locked'); }); });
    return () => s.remove();
  }, [state]);
  if (state === 'loading') return <Screen><Skeleton lines={4} /></Screen>;
  if (state === 'update') return <Screen><H1>Update BOOOK</H1><Button title="Open the store" onPress={() => Linking.openURL(STORE_URL)} /></Screen>;
  if (state === 'locked') return <Screen><H1>BOOOK is locked</H1><Button title="Unlock" onPress={check} /></Screen>;
  return <Main signedIn={state === 'in'} signedOut={() => setState('out')} refresh={check} link={link} />;
}

export default function App() {
  return <SafeAreaProvider><ThemeProvider theme={BRAND}><StatusBar style="auto" /><ScreenGuard><Root /></ScreenGuard></ThemeProvider></SafeAreaProvider>;
}
