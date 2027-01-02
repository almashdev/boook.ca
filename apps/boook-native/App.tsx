import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, AppState, KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { NavigationContainer, DefaultTheme, DarkTheme, createNavigationContainerRef, getActionFromState, StackActions, type LinkingOptions } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import * as QuickActions from 'expo-quick-actions';
import { getInitialNotification, getMessaging, onNotificationOpenedApp } from '@react-native-firebase/messaging';
import { savedLine } from '@almash/kit/native-app/saved';
import { useSavedAt } from '@almash/kit/native-app/saved-files';
import { ThemeProvider } from '@almash/kit/native-app/theme';
import { BarFrame } from '@almash/kit/native-app/bar';
import { UploadTray } from '@almash/kit/native-app/upload-parts';
import { ScreenGuard, setHere } from '@almash/kit/native-app/problem';
import { useAlertTaps, useGlance, useQuickActions } from '@almash/kit/native-app/useGlance';
import { Button, H1, P, Screen, Sides, Skeleton, success, useTheme, useWide } from './src/ui';
import { api, deviceId, goNext, onSignIn, platform, setToken, takeNext, unlock } from './src/session';
import { uploads } from './src/uploads';
import { isOffline, onOffline } from './src/net';
import { refreshAlerts, showWhileOpen } from './src/push';
import { glance } from './src/glance';
import { QUICK, quickRoles } from './src/quick';
import { ContentHome, ContentPage } from './src/nav/content';
import { FLOW_SCREENS } from './src/nav/flows';
import { AppBar } from './src/nav/bar';
import { AccountScreen } from './src/nav/account';
import { AdminPage, BreakGlassPage } from './src/nav/admin';
import { askRow } from '@almash/kit/native-app/row-first';
import { StaffPage } from './src/nav/staff';
import { Tabs } from './src/nav/tabs';
import { PersonProvider, setPartnerKey, usePerson } from './src/nav/person';
import { goto, type Nav } from './src/nav/router';
import { backToTabs } from './src/nav/router-params';
import { isSignInLink, pathOf, routeFor } from './src/nav/routes';
import { account, setInvestorToken } from './src/screens/Account/store';
import type { AccountTarget } from './src/screens/Account/logic';
import type { PageKey } from './src/screens/Admin/pages';
import { BRAND, SITE, STORE_URL, space } from './src/theme';
import { openOutside } from './src/links';

type Params = Record<string, unknown>;
const S = createNativeStackNavigator<Record<string, Params | undefined>>();
const navRef = createNavigationContainerRef<Record<string, Params | undefined>>();
const nav: Nav = {
  navigate: (n, p) => { if (navRef.isReady()) (navRef.navigate as (n: string, p?: object) => void)(n, p); },
  popTo: (n, p) => { if (navRef.isReady()) navRef.dispatch(StackActions.popTo(n, p)); }
};

const openPath = (path: string) => goto(nav, path);
const taps = { initial: () => getInitialNotification(getMessaging()), opened: (l: (m: { data?: Record<string, unknown> }) => void) => onNotificationOpenedApp(getMessaging(), l) };

// Every link to boook.ca or boook:// opens its screen over the tabs, so Back always leads home (nav/routes.ts has the table).
const linking: LinkingOptions<Record<string, Params | undefined>> = {
  prefixes: [SITE, 'https://www.boook.ca', 'boook://', Linking.createURL('/')],
  filter: (url) => !isSignInLink(url),
  getStateFromPath: (path) => {
    // boook://tab/<name> opens one tab of the bar (nav/tabs.tsx has the names)
    const tab = /^\/?tab\/([^/?#]+)$/.exec(path)?.[1];
    if (tab) return { routes: [{ name: 'Tabs', state: { routes: [{ name: decodeURIComponent(tab) }] } }] };
    askRow(path.startsWith('/') ? path : `/${path}`);
    const t = routeFor(path.startsWith('/') ? path : `/${path}`);
    if (t && !('external' in t) && t.name === 'Home') return { routes: [{ name: 'Tabs', state: { routes: [{ name: 'Home' }] } }] }; // from any tab; a side without a Home tab opens its first
    if (!t || 'external' in t) return { routes: [{ name: 'Tabs' }] };
    return { index: 1, routes: [{ name: 'Tabs' }, { name: t.name, params: t.params }] };
  },
  getActionFromState: (state, config) => { const tabs = backToTabs(state); return tabs ? StackActions.popTo('Tabs', tabs) as unknown as ReturnType<typeof getActionFromState> : getActionFromState(state, config); }
};

/** Finishes the links that sign a person in (emailed to them), whichever screen is open. Each works once. */
function SignInLinks({ ready }: { ready: boolean }) {
  const p = usePerson(); const latest = useRef(p); const used = useRef(new Set<string>());
  useEffect(() => { latest.current = p; });
  useEffect(() => {
    async function use(url: string | null) {
      if (!url || used.current.has(url)) return;
      const guest = url.includes('/account-link/'), investor = /\/investor\/in\//.test(url), partner = /\/partners\/portal\/([0-9a-f-]{36})\/([a-f0-9]{64})/.exec(url);
      if (!guest && !investor && !partner) return;
      used.current.add(url);
      if (partner) { await setPartnerKey({ id: partner[1]!, key: partner[2]! }); return latest.current.refresh(); }
      const r = guest ? await api.link(url, { device: await deviceId(), platform }) : await account.investorLink(url);
      if (!r.ok) { Alert.alert('Sign-in link', r.error); return; }
      await (guest ? setToken(r.data.token) : setInvestorToken(r.data.token));
      if (guest) { const next = Linking.parse(url).queryParams?.next; goNext(typeof next === 'string' ? next : null); }
      success(); await latest.current.refresh(investor ? 'investor' : undefined); nav.popTo!('Tabs'); // back to the tabs, never a second copy of them
      const to = takeNext(); if (to) goto(nav, to); // the page that asked for the sign-in
    }
    Linking.getInitialURL().then(use).catch(() => {});
    const s = Linking.addEventListener('url', ({ url }) => { use(url); });
    onSignIn(() => { latest.current.refresh(); }); // signed in by the claim link of a business
    return () => { s.remove(); onSignIn(null); };
  }, []);
  useEffect(() => { if (!p.signedIn) return; refreshAlerts().catch(() => {}); return showWhileOpen(); }, [p.signedIn]);
  // outside the app (REQ-120): a tap on an alert, the icon's menu, and the widget and card of the person on this phone
  useAlertTaps(Notifications, taps, openPath, ready && p.signedIn);
  useQuickActions(QuickActions, QUICK, quickRoles(p), openPath, ready);
  useGlance(glance, `${p.email}|${p.signedIn}|${p.staff?.id ?? ''}`);
  return null;
}

/** Whether that line shows, and from when the page is. */
function useOfflineLine() {
  const [off, setOff] = useState(isOffline());
  useEffect(() => onOffline(setOff), []);
  const at = useSavedAt();
  return { on: off || !!at, at };
}

/** Said once at the top while the phone has no connection, with the time of the page when it comes from this phone. The colour
 *  itself keeps clear of the side bar of an opened iPhone Duo, where the clock stands. */
function OfflineBar() {
  const { c, dark } = useTheme(); const { top, left, right } = useSafeAreaInsets();
  const { on, at } = useOfflineLine();
  if (!on) return null;
  // the clock stands on this colour: a dark one by day, a pale one at night. At the side of an opened Duo it stands on the page.
  // This StatusBar is for Android and for screens outside the stack; Main says the same to the stack
  return <View style={{ backgroundColor: c.bg }}>{left || right ? null : <StatusBar style={dark ? 'dark' : 'light'} />}<View accessibilityLiveRegion="polite" style={{ backgroundColor: c.warn, marginLeft: left, marginRight: right, paddingTop: top, paddingHorizontal: space.l }}><Text style={{ color: c.onInk, textAlign: 'center', paddingVertical: space.s, fontSize: 14, fontWeight: '600' }}>{at ? savedLine(at, undefined, undefined, true) : 'No connection. Pull down to try again.'}</Text></View></View>;
}

/** Photos on their way, over every screen (src/uploads.ts knows whose they are). */
function Tray({ tabs }: { tabs: boolean }) {
  const { wide } = useWide();
  return <UploadTray box={uploads} user="this-phone" open={openPath} bottom={tabs && !wide ? 58 : 0} />;
}

const FLOW_TITLES = Object.fromEntries(FLOW_SCREENS.map((f) => [f.name, f.title]));
const targetOf = (p: Params | undefined) => (p ?? { portal: 'guest', screen: 'stays' }) as unknown as AccountTarget;
function Main() {
  const { c, dark } = useTheme();
  const line = useOfflineLine(), { left, right } = useSafeAreaInsets();
  const base = dark ? DarkTheme : DefaultTheme; const [ready, setReady] = useState(false); const [tabs, setTabs] = useState(true);
  return (
    <NavigationContainer ref={navRef} onReady={() => setReady(true)} onStateChange={(s) => { setHere(navRef.getCurrentRoute()?.name ?? '/'); setTabs(s?.routes[s.index]?.name === 'Tabs'); }} linking={linking as never} documentTitle={{ enabled: false }} theme={{ ...base, colors: { ...base.colors, primary: c.text, background: c.bg, card: c.card, text: c.text, border: c.line } }}>
      <SignInLinks ready={ready} />
      <AppBar nav={nav} back={() => navRef.goBack()} canGoBack={() => navRef.isReady() && navRef.canGoBack()} here={() => /^staff:(.+)$/.exec(navRef.getCurrentRoute()?.name ?? '')?.[1] ?? '/staff'}>
      {/* on an iPhone the screen on top of this stack decides the clock's colour, never a StatusBar: on the offline line it is turned around */}
      <S.Navigator screenOptions={{ headerShown: false, statusBarStyle: line.on && !left && !right ? 'inverted' : 'auto' }}
        // the bar stands outside the guard, so a page that could not be drawn still has its way back
        screenLayout={({ children, route }) => <ScreenGuard>{route.name === 'Tabs' ? children : <Sides><BarFrame at={{ path: pathOf(route.name, route.params) }} title={FLOW_TITLES[route.name] ?? ''}><ScreenGuard>{children}</ScreenGuard></BarFrame></Sides>}</ScreenGuard>}>
        <S.Screen name="Tabs" component={Tabs} />
        <S.Screen name="Home">{({ navigation }) => <ContentHome navigation={navigation as unknown as Nav} />}</S.Screen>
        <S.Screen name="Page">{(x) => <ContentPage route={x.route as never} navigation={x.navigation as unknown as Nav} />}</S.Screen>
        <S.Screen name="Stay">{({ route }) => <AccountScreen target={{ portal: 'guest', screen: 'stay', number: String(route.params?.number), at: (route.params as { at?: 'guide' } | undefined)?.at }} />}</S.Screen>
        <S.Screen name="Portal">{({ route }) => <AccountScreen target={targetOf(route.params)} />}</S.Screen>
        <S.Screen name="StaffPage">{({ route }) => <StaffPage path={String(route.params?.path ?? '/staff')} />}</S.Screen>
        <S.Screen name="AdminPage">{({ route }) => <AdminPage page={(route.params?.page ?? 'listings') as PageKey} arg={route.params?.arg as string | undefined} />}</S.Screen>
        <S.Screen name="BreakGlass">{() => <BreakGlassPage />}</S.Screen>
        {FLOW_SCREENS.map((f) => <S.Screen key={f.name} name={f.name}>{() => <f.component />}</S.Screen>)}
      </S.Navigator>
      </AppBar>
      <Tray tabs={tabs} />
    </NavigationContainer>
  );
}

/** Face ID or fingerprint, when it is on: at the start and after the app was away for a minute. What was open stays open underneath. */
function Lock({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  const [locked, setLocked] = useState(true); const [first, setFirst] = useState(true);
  const asking = useRef(false); const away = useRef<number | null>(null);
  const ask = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    const ok = await unlock().catch(() => false);
    asking.current = false; setLocked(!ok); setFirst(false);
  }, []);
  useEffect(() => {
    Promise.resolve().then(ask);
    const s = AppState.addEventListener('change', (a) => {
      // the Face ID prompt and the camera make the app "inactive" too: only a real trip to the background counts
      if (a === 'background') away.current = Date.now();
      else if (a === 'active' && away.current !== null) { const gone = Date.now() - away.current; away.current = null; if (gone > 60_000) ask(); }
    });
    return () => s.remove();
  }, [ask]);
  return (
    <View style={{ flex: 1 }}>
      {locked && first ? null : children}
      {locked ? <View style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, padding: space.xl }]}><Sides><View style={{ flex: 1, justifyContent: 'center', gap: space.m }}>{first ? <Skeleton lines={4} /> : <><H1>BOOOK is locked</H1><Button title="Unlock" onPress={ask} /></>}</View></Sides></View> : null}
    </View>
  );
}

function Root() {
  const { c } = useTheme(); const { top } = useSafeAreaInsets();
  const [old, setOld] = useState(false);
  useEffect(() => { api.meta().then((m) => { if (!m.ok && m.code === 'update_app') setOld(true); }); }, []);
  if (old) return <View style={{ flex: 1, paddingTop: top, backgroundColor: c.bg }}><Sides><Screen><H1>Update BOOOK</H1><P>This version is too old to talk to us safely. The new one is in the store.</P><Button title="Open the store" onPress={() => openOutside(STORE_URL)} /></Screen></Sides></View>;
  const wait = <View style={{ flex: 1, paddingTop: top + space.xl, backgroundColor: c.bg }}><Sides><Screen><Skeleton lines={5} /></Screen></Sides></View>;
  // Android draws the keyboard over the app: the whole app makes room (iPhone screens do it themselves, src/ui.tsx)
  const body = <><OfflineBar /><Main /></>;
  return <Lock><PersonProvider wait={wait}>{Platform.OS === 'android' ? <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>{body}</KeyboardAvoidingView> : <View style={{ flex: 1 }}>{body}</View>}</PersonProvider></Lock>;
}

/** An alert can start the app behind the Lock Screen (it renews the widget): Face ID and the sign-in wait until the app is in front. */
function Front({ children }: { children: ReactNode }) {
  const [front, setFront] = useState(AppState.currentState !== 'background');
  useEffect(() => { if (front) return; const s = AppState.addEventListener('change', (a) => { if (a === 'active') setFront(true); }); const t = setTimeout(() => { if (AppState.currentState === 'active') setFront(true); }, 0); return () => { s.remove(); clearTimeout(t); }; }, [front]);
  return front ? children : null;
}

export default function App() {
  return <SafeAreaProvider><ThemeProvider theme={BRAND}><StatusBar style="auto" /><ScreenGuard><Front><Root /></Front></ScreenGuard></ThemeProvider></SafeAreaProvider>;
}
