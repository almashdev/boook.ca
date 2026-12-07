import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { NavigationContainer, DefaultTheme, DarkTheme, type LinkingOptions, type NavigatorScreenParams } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import { ThemeProvider } from '@almash/kit/native-app/theme';
import { useTheme, Screen, H1, Button, Skeleton } from './src/ui';
import { api, getToken, setToken, unlock } from './src/session';
import { refreshAlerts } from './src/push';
import { SignIn } from './src/screens/SignIn';
import { Places } from './src/screens/Places';
import { Place } from './src/screens/Place';
import { Stays } from './src/screens/Stays';
import { Stay } from './src/screens/Stay';
import { Updates } from './src/screens/Updates';
import { Settings } from './src/screens/Settings';
import { BRAND, SITE } from './src/theme';

type TabList = { Places: undefined; Stays: undefined; Updates: undefined; Settings: undefined };
type Stack = { Tabs: NavigatorScreenParams<TabList> | undefined; Place: { slug: string }; Stay: { number: string } };
const S = createNativeStackNavigator<Stack>();
const T = createBottomTabNavigator<TabList>();
// Links from emails and texts (universal links and app links on boook.ca) open the matching screen.
const linking: LinkingOptions<Stack> = { prefixes: [SITE, 'boook://', Linking.createURL('/')], config: { screens: { Place: 'book/:slug', Stay: 'account/stays/:number', Tabs: { screens: { Places: 'book', Stays: 'account', Updates: 'account/updates', Settings: 'account/notifications' } } } } };

function Main({ signedOut }: { signedOut: () => void }) {
  const { c } = useTheme();
  const base = c.bg === BRAND.dark.bg ? DarkTheme : DefaultTheme;
  return (
    <NavigationContainer linking={linking} theme={{ ...base, colors: { ...base.colors, primary: c.ink, background: c.bg, card: c.card, text: c.text, border: c.line } }}>
      <S.Navigator>
        <S.Screen name="Tabs" options={{ headerShown: false }}>{({ navigation }) => (
          <T.Navigator screenOptions={{ tabBarActiveTintColor: c.ink, tabBarLabelStyle: { fontSize: 12 } }}>
            <T.Screen name="Places" options={{ title: 'Places' }}>{() => <Places open={(slug) => navigation.navigate('Place', { slug })} />}</T.Screen>
            <T.Screen name="Stays" options={{ title: 'My stays' }}>{() => <Stays open={(number) => navigation.navigate('Stay', { number })} />}</T.Screen>
            <T.Screen name="Updates" options={{ title: 'Updates' }} component={Updates} />
            <T.Screen name="Settings" options={{ title: 'Settings' }}>{() => <Settings signedOut={signedOut} />}</T.Screen>
          </T.Navigator>
        )}</S.Screen>
        <S.Screen name="Place" options={{ title: '' }}>{({ route }) => <Place slug={route.params.slug} />}</S.Screen>
        <S.Screen name="Stay" options={{ title: 'Your stay' }}>{({ route }) => <Stay number={route.params.number} />}</S.Screen>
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
  useEffect(() => { Promise.resolve().then(check); }, [check]);
  // coming back to the app asks for Face ID or fingerprint again, when it is on
  useEffect(() => {
    if (state !== 'in') return;
    const s = AppState.addEventListener('change', (a) => { if (a === 'active') unlock().then((ok) => { if (!ok) setState('locked'); }); });
    return () => s.remove();
  }, [state]);
  if (state === 'loading') return <Screen><Skeleton lines={4} /></Screen>;
  if (state === 'update') return <Screen><H1>Update BOOOK</H1><Button title="Open the store" onPress={() => Linking.openURL(`${SITE}/app`)} /></Screen>;
  if (state === 'out') return <SignIn onDone={check} link={link} />;
  if (state === 'locked') return <Screen><H1>BOOOK is locked</H1><Button title="Unlock" onPress={check} /></Screen>;
  return <Main signedOut={() => setState('out')} />;
}

export default function App() {
  return <SafeAreaProvider><ThemeProvider theme={BRAND}><StatusBar style="auto" /><Root /></ThemeProvider></SafeAreaProvider>;
}
