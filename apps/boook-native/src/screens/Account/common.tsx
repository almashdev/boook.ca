import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { Switch, Text, TextInput, View } from 'react-native';
import { useFresh } from '../../nav/fresh';
import type { Answer } from '@almash/kit/native-app/api-core';
import type { PullAction } from '@almash/kit/native-app/pull-actions';
import { Badge, Button, Card, Empty, Enter, H1, H2, Note, P, Pressy, PullActionsList, Screen, Skeleton, useWide, success, useTheme } from '../../ui';
import { HIT, space } from '../../theme';
import { nice } from '../../words';
import { matches, type AccountTarget } from './logic';

// Pieces every account screen shares: loading, error and offline states in the site's words, pull-down actions on lists,
// and a small stack so a portal can open a stay, a statement or a property and come back.
export type Go = (t: AccountTarget) => void;
/** What the account portals ask the app to open that belongs to other screens: an offer to sign and pay, a page of the site's own content, the places list. */
export type Ext = { offer: (token: string) => void; open: (path: string) => void; find: () => void; signOut: () => void };
export const NavCtx = createContext<{ go: Go; back: (() => void) | null; done?: () => void; ext: Ext }>({ go: () => {}, back: null, ext: { offer: () => {}, open: () => {}, find: () => {}, signOut: () => {} } });
export const useNav = () => useContext(NavCtx);

export type Loaded<T> = { data: T | null; err: string | null; loading: boolean; offline: boolean; reload: () => Promise<void>; set: (v: T | null) => void };
export function useLoad<T>(fn: () => Promise<Answer<T>>, deps: unknown[] = []): Loaded<T> {
  const [data, set] = useState<T | null>(null); const [err, setErr] = useState<string | null>(null); const [loading, setLoading] = useState(true); const [offline, setOffline] = useState(false);
  // deps come from the caller (a screen's own inputs), so the list cannot be an array literal here
  // eslint-disable-next-line react-hooks/use-memo, react-hooks/exhaustive-deps
  const reload = useCallback(async () => { const r = await fn(); if (r.ok) { set(r.data); setErr(null); setOffline(false); } else { setErr(r.error); setOffline(r.code === 'offline'); } setLoading(false); }, deps);
  useFresh(reload);
  return { data, err, loading, offline, reload, set };
}

/** Skeleton while loading, the words and a retry when it failed with nothing to show, a quiet note when offline with old data. */
export function State<T>({ l, children, lines = 4 }: { l: Loaded<T>; children: (d: T) => ReactNode; lines?: number }) {
  if (l.data === null && l.loading) return <Skeleton lines={lines} />;
  if (l.data === null) return <Card><Note kind="bad">{l.err ?? 'Something went wrong. Try again.'}</Note><Button title="Try again" kind="quiet" onPress={l.reload} /></Card>;
  return <>{l.err && l.offline ? <Note kind="warn">{`${l.err} Showing what we had last.`}</Note> : l.err ? <Note kind="bad">{l.err}</Note> : null}{children(l.data)}</>;
}

export function Page({ title, lead, children, scroll = true }: { title: string; lead?: string; children: ReactNode; scroll?: boolean }) {
  const { back } = useNav();
  const body = <>{back ? <Button title="Back" kind="quiet" onPress={back} /> : null}<H1>{title}</H1>{lead ? <P quiet>{lead}</P> : null}{children}</>;
  return <Screen scroll={scroll}>{body}</Screen>;
}

export function Section({ title, children, i = 0 }: { title?: string; children: ReactNode; i?: number }) {
  return <Enter i={i}><Card>{title ? <H2>{title}</H2> : null}{children}</Card></Enter>;
}
export type Msg = { kind: 'ok' | 'bad'; text: string } | null;
export function useMsg(): [Msg, (m: Msg) => void, ReactNode] {
  const [m, set] = useState<Msg>(null);
  return [m, set, m ? <Note kind={m.kind}>{m.text}</Note> : null];
}
/** Runs an action: busy state, the error in words, the ok words, a success tick. */
export function useAction(setMsg: (m: Msg) => void) {
  const [busy, setBusy] = useState(false);
  const run = async <T,>(fn: () => Promise<Answer<T>>, okText: string, after?: () => unknown): Promise<Answer<T>> => {
    setBusy(true); setMsg(null);
    const r = await fn();
    setBusy(false);
    if (r.ok) { setMsg({ kind: 'ok', text: okText }); success(); await after?.(); } else setMsg({ kind: 'bad', text: r.error });
    return r;
  };
  return { busy, run };
}

export function KV({ k, v }: { k: string; v: string }) {
  const { c } = useTheme();
  return <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m, paddingVertical: 2 }}><Text style={{ color: c.text2, flexShrink: 1 }}>{nice(k)}</Text><Text style={{ color: c.text, fontWeight: '600', textAlign: 'right', flexShrink: v.length < 14 ? 0 : 1 }}>{nice(v)}</Text></View>;
}
export { Choose as Chips } from '../../ui';
export function Stars({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  const { c } = useTheme();
  return <View style={{ gap: 4 }}><Text style={{ color: c.text2 }}>{label}</Text><View style={{ flexDirection: 'row', gap: space.s }}>{[1, 2, 3, 4, 5].map((n) => (
    <Pressy key={n} label={`${n} of 5`} onPress={() => onChange(n === value ? 0 : n)}><Text style={{ fontSize: 30, color: n <= value ? c.accent : c.line }}>{n <= value ? '★' : '☆'}</Text></Pressy>))}</View></View>;
}
export function Toggle({ label, value, onChange, disabled }: { label: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const { c } = useTheme();
  return <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m, minHeight: HIT }}><Text style={{ flex: 1, color: c.text, fontSize: 16 }}>{label}</Text><Switch style={{ alignSelf: 'center' }} trackColor={{ true: '#A8893A' }} thumbColor="#FFFFFF" value={value} disabled={disabled} onValueChange={onChange} accessibilityLabel={label} /></View>;
}
export function SearchBox({ value, onChange, placeholder = 'Search' }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  const { c } = useTheme();
  return <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={c.text2} accessibilityLabel={placeholder} autoFocus returnKeyType="search" clearButtonMode="while-editing"
    style={{ minHeight: HIT, borderWidth: 1, borderColor: c.line, borderRadius: 0, paddingHorizontal: space.m, color: c.text, backgroundColor: c.card, fontSize: 16 }} />;
}

/** A list with the pull-down actions: a short pull shows search, a longer one refreshes, a long hold opens the tray. */
export function PullList<T>({ rows, keyOf, render, text, actions, onAction, onRefresh, emptyTitle, emptyBody, header, loading }: {
  rows: T[] | null; keyOf: (r: T) => string; render: (r: T, i: number) => ReactNode; text: (r: T) => string; actions: PullAction[]; onAction?: (id: string) => void; onRefresh: () => Promise<unknown>;
  emptyTitle: string; emptyBody?: string; header?: ReactNode; loading?: boolean }) {
  const { columns } = useWide();
  const [q, setQ] = useState(''); const [searching, setSearching] = useState(false);
  const shown = rows ? matches(rows, q, text) : [];
  return (
    <PullActionsList<T> columns={columns} data={shown} keyExtractor={keyOf} actions={actions} hasSearch onSearch={() => setSearching(true)} onRefresh={onRefresh}
      onAction={(id) => { if (id === 'search') setSearching(true); else onAction?.(id); }}
      header={<View style={{ gap: space.m }}>{header}{searching ? <SearchBox value={q} onChange={setQ} /> : null}{searching ? <Button title="Close search" kind="quiet" onPress={() => { setQ(''); setSearching(false); }} /> : null}</View>}
      ListEmptyComponent={loading ? <Skeleton lines={4} /> : <Empty title={q ? 'Nothing matches' : emptyTitle} body={q ? 'Try other words.' : emptyBody} />}
      renderItem={({ item, index }) => <Enter i={index}>{render(item, index)}</Enter>} />
  );
}
export { Badge };
