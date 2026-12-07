import { adminPortal } from './admin';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { PortalShell, type Portal } from '@almash/kit/native-app/PortalShell';
import { staffApi, getStaffToken, setStaffToken, type StaffMenu } from '../api-staff';
import { StaffScreen } from '../screens/Staff/StaffScreen';
import { StaffSignIn } from '../screens/Staff/StaffSignIn';
import { staffPathFrom } from '../screens/Staff/logic';
import { Button, H1, Note, P, Row, Screen, Skeleton, useTheme } from '../ui';
import { space } from '../theme';

// What App.tsx needs from the staff slice: <StaffEntry/> (the whole staff portal, with its own sign-in and tabs per role),
// and staffLinkPath(url) to open a staff page from a link (https://boook.ca/staff/...) inside the app.
export { staffPathFrom as staffLinkPath };
export const STAFF_LINK_PREFIXES = ['boook://staff-signin'] as const;

/** A stack of site paths inside one tab: opening a row pushes, Back pops. */
function Stack({ root, onAuth, onStepUp }: { root: string; onAuth: () => void; onStepUp: () => Promise<boolean> }) {
  const [stack, setStack] = useState<string[]>([root]);
  const top = stack[stack.length - 1]!;
  const open = useCallback((p: string) => setStack((s) => (s[s.length - 1] === p ? s : [...s, p])), []);
  return (
    <View style={{ flex: 1 }}>
      {stack.length > 1 ? <View style={{ padding: space.s }}><Button title="Back" kind="quiet" onPress={() => setStack((s) => s.slice(0, -1))} /></View> : null}
      <StaffScreen key={top} path={top} open={open} onAuth={onAuth} onStepUp={onStepUp} />
    </View>
  );
}

function More({ menu, onSignOut, onAuth, onStepUp }: { menu: StaffMenu; onSignOut: () => void; onAuth: () => void; onStepUp: () => Promise<boolean> }) {
  const [path, setPath] = useState<string | null>(null);
  if (path) return <View style={{ flex: 1 }}><View style={{ padding: space.s }}><Button title="Back to the menu" kind="quiet" onPress={() => setPath(null)} /></View><Stack key={path} root={path} onAuth={onAuth} onStepUp={onStepUp} /></View>;
  return (
    <Screen>
      <H1>{menu.name ?? 'Staff'}</H1>
      <P quiet>{menu.role.replace('_', ' ')}</P>
      {menu.grace ? <Note kind="warn">The sign-in service is not answering. Money actions wait until it is back.</Note> : null}
      {menu.more.filter((m) => !menu.tabs.some((t) => t.path === m.path)).map((m) => <Row key={m.path} title={m.label} onPress={() => setPath(m.path)} />)}
      <Row title="Report a problem" onPress={() => setPath('/staff/bug')} />
      <Button title="Sign out" kind="quiet" onPress={onSignOut} />
    </Screen>
  );
}

type State = 'loading' | 'out' | 'in' | 'again' | 'offline';
export function StaffEntry({ onExit, initialPath }: { onExit?: () => void; initialPath?: string | null }): ReactNode {
  const { c } = useTheme(); void c;
  const [state, setState] = useState<State>('loading');
  const [menu, setMenu] = useState<StaffMenu | null>(null);
  const [rev, setRev] = useState(0);
  const check = useCallback(async () => {
    if (!(await getStaffToken())) return setState('out');
    const m = await staffApi.menu();
    if (m.ok) { setMenu(m.data); setState('in'); }
    else if (m.code === 'auth') { await setStaffToken(null); setState('out'); }
    else setState('offline');
  }, []);
  useEffect(() => { Promise.resolve().then(check); }, [check]);
  const lost = useCallback(async () => { await setStaffToken(null); setMenu(null); setState('out'); }, []);
  const signOut = useCallback(async () => { await staffApi.signOut(); await lost(); onExit?.(); }, [lost, onExit]);
  const stepUp = useCallback(async () => { setState('again'); return false; }, []);
  if (state === 'loading') return <Screen><Skeleton lines={4} /></Screen>;
  if (state === 'offline') return <Screen><Note kind="warn">No connection. Check your signal and try again.</Note><Button title="Try again" onPress={check} /></Screen>;
  if (state === 'out' || state === 'again') return <StaffSignIn again={state === 'again'} onDone={() => { setRev((r) => r + 1); check(); }} onBack={onExit} />;
  if (!menu) return null;
  const portal: Portal = {
    id: 'staff', label: 'Staff', role: menu.role,
    tabs: [
      ...menu.tabs.map((t) => ({ id: t.id, label: t.label, render: () => <Stack key={`${t.id}-${rev}`} root={t.id === menu.tabs[0]!.id && initialPath ? initialPath : t.path} onAuth={lost} onStepUp={stepUp} /> })),
      { id: 'more', label: 'More', render: () => <More menu={menu} onSignOut={signOut} onAuth={lost} onStepUp={stepUp} /> }
    ]
  };
  return <PortalShell portals={menu.role === 'admin' ? [adminPortal, portal] : [portal]} roles={[menu.role]} />;
}
