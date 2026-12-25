import { useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { BarTop, HeadCtx } from '@almash/kit/src/native-app/rn/bar-head.ts';
import { getStaffToken, setStaffToken } from '../api-staff';
import { ReportBug } from '../screens/Staff/ReportBug';
import { StaffScreen } from '../screens/Staff/StaffScreen';
import { StaffSignIn } from '../screens/Staff/StaffSignIn';
import { findPages, menuGroups, youPages } from '../screens/Staff/menu';
import { Button, Card, Columns, Empty, Field, H1, Note, P, Row, Screen, useTheme, useWide } from '../ui';
import { MODE_WORDS } from './modes';
import { usePerson } from './person';
import { goto, type Nav } from './router';

// The staff side: any staff page by its site path, behind the staff sign-in, and the grouped menu. Pages open on the app's
// own stack, so Back, the swipe and links work the same everywhere.

/** Shows a staff or Admin page to signed-in staff, else the sign-in. A second step keeps what was typed underneath. */
export function StaffGate({ children }: { children: (o: { onAuth: () => void; onStepUp: () => Promise<boolean> }) => ReactNode }) {
  const p = usePerson(); const { c } = useTheme(); const top = useContext(BarTop);
  const [again, setAgain] = useState<((ok: boolean) => void) | null>(null);
  const onAuth = useCallback(() => { setStaffToken(null).then(() => p.refresh()); }, [p]);
  const onStepUp = useCallback(() => new Promise<boolean>((done) => setAgain(() => done)), []);
  const end = (ok: boolean) => { again?.(ok); setAgain(null); };
  if (!p.staff) return <SignInOrRetry />;
  return (
    <View style={{ flex: 1 }}>
      {children({ onAuth, onStepUp })}
      {/* it lies over the page and is not the page: the bar keeps the page's own name */}
      {again ? <View style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, paddingTop: top }]}><HeadCtx.Provider value={null}><StaffSignIn again onDone={() => { p.refresh('staff').then(() => end(true)); }} onBack={() => end(false)} /></HeadCtx.Provider></View> : null}
    </View>
  );
}
function SignInOrRetry() {
  const p = usePerson(); const [kept, setKept] = useState<boolean | null>(null);
  useMemo(() => { getStaffToken().then((t) => setKept(!!t)); }, []);
  // a session is on this phone but the site could not be reached: do not ask to sign in again
  if (kept) return <Screen><Note kind="warn">No connection. Check your signal and try again.</Note><Button title="Try again" onPress={() => p.refresh('staff')} /></Screen>;
  return <StaffSignIn onDone={() => p.refresh('staff')} />;
}

export function StaffPage({ path }: { path: string }) {
  const nav = useNavigation() as unknown as Nav;
  const open = useCallback((to: string) => goto(nav, to), [nav]);
  const [page, query = ''] = path.split('?');
  if (page === '/staff/bug') return <StaffGate>{() => <ReportBug page={new URLSearchParams(query).get('page') ?? '/staff'} open={open} />}</StaffGate>;
  return <StaffGate>{(g) => <StaffScreen key={path} path={path} open={open} {...g} />}</StaffGate>;
}

/** The Menu tab: find box, groups that open in place, the other sides of the app, sign out. */
export function StaffMenuTab() {
  const p = usePerson(); const nav = useNavigation() as unknown as Nav; const { wide } = useWide();
  const [q, setQ] = useState(''); const [open, setOpen] = useState<string | null>(null); const [reports, setReports] = useState<string | null>(null);
  const m = p.staff;
  const { groups, you } = useMemo(() => { const o = m ? { more: m.more, tabs: m.tabs, admin: m.role === 'admin' } : null; return o ? { groups: menuGroups(o), you: youPages(o) } : { groups: [], you: [] }; }, [m]);
  if (!m) return <SignInOrRetry />;
  const go = (h: string) => goto(nav, h), found = findPages([...groups, { title: 'You', icon: 'user', entries: you }], q), role = m.role.replace('_', ' ');
  const small = groups.reduce((n, g) => n + g.entries.length + (g.reports?.entries.length ?? 0), 0) <= 7;
  return (
    <Screen>
      <H1>{m.name ?? 'Staff'}</H1>
      <P quiet>{`${role[0]!.toUpperCase()}${role.slice(1)}`}</P>
      {m.grace ? <Note kind="warn">The sign-in service is not answering. Money actions wait until it is back.</Note> : null}
      {small ? <Card>{groups.flatMap((g) => [...g.entries, ...(g.reports?.entries ?? [])]).map((e) => <Row key={e.path} title={e.label} onPress={() => go(e.path)} />)}</Card> : <>
        <Field label="Find a page" value={q} onChangeText={setQ} placeholder="For example: payouts" autoCapitalize="none" autoCorrect={false} returnKeyType="search" clearButtonMode="while-editing" />
        {m.role !== 'crew' ? <Button kind="quiet" title={q.trim().length > 1 ? `Search stays, guests and places for "${q.trim()}"` : 'Search stays, guests and places'} onPress={() => go(q.trim().length > 1 ? `/staff/search?q=${encodeURIComponent(q.trim())}` : '/staff/search')} /> : null}
        {q.trim() ? (found.length ? <Card>{found.map((e) => <Row key={e.path} title={e.label} detail={e.lead} onPress={() => go(e.path)} />)}</Card> : <Empty title="No page has that name" body="Try another word, or search the stays and people." />)
          : <Columns>{groups.map((g) => { const on = wide || open === g.title; return <Card key={g.title}><Row icon={g.icon} title={g.title} trailing={wide ? undefined : on ? 'Close' : `${g.entries.length}`} onPress={wide ? undefined : () => setOpen(on ? null : g.title)} />{on ? g.entries.map((e) => <Row key={e.path} title={e.label} onPress={() => go(e.path)} />) : null}
            {on && g.reports ? <><Row title={g.reports.title} trailing={reports === g.title ? 'Close' : `${g.reports.entries.length}`} onPress={() => setReports((v) => (v === g.title ? null : g.title))} />{reports === g.title ? g.reports.entries.map((e) => <Row key={e.path} title={e.label} detail={e.lead} onPress={() => go(e.path)} />) : null}</> : null}</Card>; })}</Columns>}
      </>}
      {q.trim() && !small ? null : <Card>{you.map((e) => <Row key={e.path} title={e.label} onPress={() => go(e.path)} />)}</Card>}
      <Card>
        <Row icon="problem" title="Report a problem" onPress={() => go('/staff/bug')} />
        {p.modes.filter((x) => x !== 'staff').map((x) => <Row key={x} title={`Switch to ${MODE_WORDS[x].toLowerCase()}`} onPress={() => p.setMode(x)} />)}
        <Row icon="leave" title="Sign out" onPress={() => { p.staffOut(); }} />
      </Card>
    </Screen>
  );
}
