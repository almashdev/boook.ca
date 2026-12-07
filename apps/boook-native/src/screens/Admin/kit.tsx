import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Switch, Text, View } from 'react-native';
import type { Answer } from '@almash/kit/native-app/api-core';
import { PullActionsList } from '@almash/kit/native-app/PullActions';
import type { PullAction } from '@almash/kit/native-app/pull-actions';
import type { AdminApi } from '../../api-admin';
import { Badge as KitBadge, Button, Card, Empty, Field, H1, H2, Note, P, Screen, Skeleton, success, useTheme } from '../../ui';
import { HIT, space } from '../../theme';

export { Button, Card, Empty, Field, H1, H2, Note, P, Screen, Skeleton, success, useTheme, KitBadge as Badge };

/** What every Admin screen gets: the typed API, and a way to open another admin page (a key and an optional id). */
export type AdminProps = { api: AdminApi; go: (page: string, arg?: string) => void };

/** Loads once, keeps the last answer while it reloads, and says in the site's words when it could not. */
export function useLoad<T>(fn: () => Promise<Answer<T>>) {
  const [data, setData] = useState<T | null>(null); const [err, setErr] = useState<{ error: string; code: string } | null>(null);
  const ref = useRef(fn); ref.current = fn;
  const reload = useCallback(async () => { const r = await ref.current(); if (r.ok) { setData(r.data); setErr(null); } else setErr({ error: r.error, code: r.code }); }, []);
  useEffect(() => { Promise.resolve().then(reload); }, [reload]);
  return { data, err, reload, loading: data === null && err === null };
}

/** Runs a write: busy while it runs, the site's answer as a note, and a reload when it worked. */
export function useAct(after?: () => void | Promise<unknown>) {
  const [msg, setMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null); const [busy, setBusy] = useState(false);
  const run = useCallback(async (fn: () => Promise<Answer<unknown>>, done: string) => {
    setBusy(true); setMsg(null);
    const r = await fn();
    setBusy(false);
    if (r.ok) { const m = (r.data as { message?: string } | null)?.message; setMsg({ kind: 'ok', text: m || done }); success(); await after?.(); } else setMsg({ kind: 'bad', text: r.error });
    return r.ok;
  }, [after]);
  return { msg, busy, run, say: setMsg };
}
export const Say = ({ m }: { m: { kind: 'ok' | 'bad'; text: string } | null }) => (m ? <Note kind={m.kind}>{m.text}</Note> : null);

/** Money and other actions that cannot be taken back ask once, in words, before they go. */
export const sure = (title: string, body: string, yes: string): Promise<boolean> => new Promise((res) => Alert.alert(title, body, [{ text: 'Cancel', style: 'cancel', onPress: () => res(false) }, { text: yes, onPress: () => res(true) }], { cancelable: true, onDismiss: () => res(false) }));

export function Section({ title, lead, children }: { title?: string; lead?: string; children?: ReactNode }) {
  return <Card>{title ? <H2>{title}</H2> : null}{lead ? <P quiet>{lead}</P> : null}{children}</Card>;
}
export function Line({ k, v, badge, tone }: { k?: string; v: string; badge?: string; tone?: 'ok' | 'warn' | 'bad' | 'accent' }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 2, paddingVertical: space.xs }}>
      {k ? <Text style={{ fontSize: 13, color: c.text2 }}>{k}</Text> : null}
      <Text style={{ fontSize: 16, color: c.text }}>{v}</Text>
      {badge ? <View style={{ alignSelf: 'flex-start' }}><KitBadge kind={tone ?? 'accent'}>{badge}</KitBadge></View> : null}
    </View>
  );
}
export function Flag({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m, minHeight: HIT }}>
      <Text style={{ flex: 1, fontSize: 16, color: c.text }}>{label}</Text>
      <Switch value={value} onValueChange={onChange} accessibilityLabel={label} />
    </View>
  );
}
/** One choice out of a few, as a row of buttons (the site's select). */
export function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<[T, string]>; onChange: (v: T) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: space.xs }}>
      <Text style={{ fontSize: 13, color: c.text2 }}>{label}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {options.map(([v, l]) => <View key={v} style={{ minWidth: 96 }}><Button kind={v === value ? 'primary' : 'quiet'} title={l} onPress={() => onChange(v)} /></View>)}
      </View>
    </View>
  );
}
export const T = (p: Parameters<typeof Field>[0]) => <Field autoCapitalize="none" autoCorrect={false} {...p} />;
export const N = (p: Parameters<typeof Field>[0]) => <Field keyboardType="decimal-pad" autoCapitalize="none" {...p} />;
export const M = (p: Parameters<typeof Field>[0] & { rows?: number }) => <Field multiline numberOfLines={p.rows ?? 3} style={{ minHeight: 24 * (p.rows ?? 3) + 16, textAlignVertical: 'top' }} {...p} />;
export function useForm<T extends Record<string, string | boolean>>(initial: T) {
  const [v, setV] = useState<T>(initial);
  return { v, set: <K extends keyof T>(k: K) => (x: T[K]) => setV((o) => ({ ...o, [k]: x })), reset: () => setV(initial), all: setV };
}

export type Block = { key: string; node: ReactNode };
/**
 * One list screen: loading, error and offline states in the site's words, pull to refresh, and the pull tray with
 * search and the page's own actions (PullActionsList). `build` turns the data and the search text into the blocks shown.
 */
export function ListPage<D>({ title, lead, load, build, header, actions = [], onAction, searchable = false, emptyTitle = 'Nothing here', emptyBody, controls }: {
  title: string; lead?: string; load: () => Promise<Answer<D>>; build: (d: D, q: string, reload: () => Promise<void>) => Block[]; header?: (d: D, reload: () => Promise<void>) => ReactNode;
  actions?: PullAction[]; onAction?: (id: string, d: D | null) => void; searchable?: boolean; emptyTitle?: string; emptyBody?: string; controls?: ReactNode;
}) {
  const { c } = useTheme();
  const { data, err, reload, loading } = useLoad(load);
  const [q, setQ] = useState(''); const [showSearch, setShowSearch] = useState(false);
  const blocks = data ? build(data, q, reload) : [];
  const head = (
    <View style={{ gap: space.m, padding: space.l, paddingBottom: space.s }}>
      <H1>{title}</H1>
      {lead ? <P quiet>{lead}</P> : null}
      {err ? <View style={{ gap: space.s }}><Note kind="bad">{err.error}</Note><Button kind="quiet" title="Try again" onPress={reload} /></View> : null}
      {showSearch || q ? <Field label="Search" value={q} onChangeText={setQ} autoCapitalize="none" autoCorrect={false} returnKeyType="search" /> : null}
      {controls}
      {data && header ? header(data, reload) : null}
    </View>
  );
  if (loading) return <View style={{ flex: 1, backgroundColor: c.bg }}><View style={{ padding: space.l, gap: space.m }}><H1>{title}</H1><Skeleton lines={5} /></View></View>;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <PullActionsList<Block>
        data={blocks} keyExtractor={(b) => b.key} renderItem={({ item }) => <View style={{ paddingHorizontal: space.l, paddingBottom: space.m }}>{item.node}</View>}
        header={head} actions={actions} onAction={(id) => onAction?.(id, data)} onRefresh={reload} hasSearch={searchable} onSearch={() => setShowSearch(true)}
        ListEmptyComponent={data && !err ? <View style={{ padding: space.l }}><Empty title={q ? 'Nothing matches' : emptyTitle} body={q ? 'Try other words.' : emptyBody} /></View> : null}
        keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: space.xl }} />
    </View>
  );
}
