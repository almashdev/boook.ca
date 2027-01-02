import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import { useFresh } from '../../nav/fresh';
import { openOutside } from '../../links';
import { niceDoc } from '../../words';
import type { Act, Block, Doc } from '../../../../../src/server/mobile/staff/doc.ts';
import { staffApi } from '../../api-staff';
import { Badge, Button, Empty, Enter, H1, Note, P, Sheet, Skeleton, Screen, PullActionsList, Columns } from '../../ui';
import { space } from '../../theme';
import { own, saveLater, uploads } from '../../uploads';
import { BlockView, kind, type Run } from './StaffBlocks';
import { bodyFor, matches, rowsFor, saidOf, type Values } from './logic';

type Props = { path: string; open: (path: string) => void; onAuth: () => void; onStepUp: () => Promise<boolean> };
const filterBlocks = (bs: Block[], q: string): Block[] => bs.map((b) => (b.t === 'list' ? { ...b, items: b.items.filter((i) => matches(i, q)) } : b.t === 'card' ? { ...b, body: filterBlocks(b.body, q) } : b));

/** One staff screen: the site page for `path`, drawn natively with the same data, filters, words and buttons. */
export function StaffScreen({ path, open, onAuth, onStepUp }: Props) {
  const [doc, setDoc] = useState<Doc | null>(null);
  const [err, setErr] = useState<{ text: string; code: string } | null>(null);
  const [q, setQ] = useState('');
  const [stepUp, setStepUp] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const live = useRef(true);

  const load = useCallback(async () => {
    const r = await staffApi.screen(path);
    if (!live.current) return;
    if (r.ok) { setDoc(niceDoc(r.data)); setErr(null); }
    else if (r.code === 'auth') onAuth();
    else setErr({ text: r.error, code: r.code });
  }, [path, onAuth]);
  useEffect(() => { live.current = true; Promise.resolve().then(() => { setDoc(null); setErr(null); }); return () => { live.current = false; }; }, [load]);
  useFresh(load);
  // pages that update by themselves on the site (Inbox, Today, Now) refresh while the app is open
  useEffect(() => {
    if (!doc?.refresh_s) return;
    const t = setInterval(() => { if (AppState.currentState === 'active') load(); }, doc.refresh_s * 1000);
    return () => clearInterval(t);
  }, [doc?.refresh_s, load]);

  const run: Run = useMemo(() => ({
    open,
    refresh: load, picture: staffApi.fileSource,
    look: async (a: Act, v: Values) => { const b = bodyFor(a, v), r = await staffApi.act(b.do, b.p); if (r.ok) return r.data.look ?? 'Update BOOOK to see a preview.'; if (r.code === 'auth') onAuth(); return r.error; },
    act: async (a: Act, v: Values) => {
      const b = bodyFor(a, v), what = a.do === 'checkin_complete' ? 'checkin' : a.do === 'turnover_done' ? 'turnover' : null, group = own('staff', `${what}:${String(b.p.id)}`), here = uploads.group(group).length;
      // photos still on their way: the finish waits for them behind the person, who goes on to the next one
      // too few photos, or a checklist line open: the server says so now
      if (what && uploads.unsent(group) && b.p._open !== true && here >= Number(b.p._short ?? 0)) {
        if (!saveLater(group, 'act', { body: b, label: what === 'checkin' ? 'The check-in visit' : 'The turnover', href: path })) return uploads.words.signIn;
        open(`/staff/${what}s`); return null;
      }
      const r = await staffApi.act(b.do, b.p);
      if (r.ok) {
        if (r.data.call_url) { setNotice('The call opens on the shared line.'); openOutside(r.data.call_url); }
        if (r.data.go) open(r.data.go); else { if (!r.data.call_url) setNotice(saidOf(a.label)); load(); }
        return null;
      }
      if (r.code === 'auth') { onAuth(); return r.error; }
      if (r.step_up) { setStepUp(true); return r.error; }
      return r.error;
    }
  }), [open, load, onAuth, path]);

  if (!doc) return <Screen>{err ? <><Note kind="bad">{err.text}</Note>{err.code === 'refused' ? null : <Button title="Try again" onPress={load} />}</> : <Skeleton lines={6} />}</Screen>;
  const blocks = q ? filterBlocks(doc.blocks, q) : doc.blocks;
  const pull = (doc.pull ?? []).map((p) => ({ id: p.id, label: p.label }));
  return (
    <>
      <PullActionsList
        roomy data={rowsFor(blocks)} keyExtractor={(_b, i) => String(i)} contentContainerStyle={{ padding: space.l, gap: space.m }}
        actions={pull} search={doc.search ? { value: q, onChange: setQ, placeholder: 'Search this list' } : undefined} onRefresh={load}
        onAction={(id) => { const p = doc.pull?.find((x) => x.id === id); if (p?.go) open(p.go); else if (p?.act) run.act(p.act, {}); }}
        header={(
          <View style={{ gap: space.m }}>
            <Enter><H1>{doc.title}</H1></Enter>
            {doc.badges?.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{doc.badges.map((b, i) => <Badge key={i} kind={kind(b.tone)}>{b.t}</Badge>)}</View> : null}
            {doc.lead ? <P quiet>{doc.lead}</P> : null}
            {err ? <Note kind="warn">{err.code === 'offline' ? 'No connection. Showing what loaded last. Pull down to try again.' : err.text}</Note> : null}
            {notice ? <Note kind="ok">{notice}</Note> : null}
          </View>
        )}
        ListEmptyComponent={<Empty title="Nothing here" />}
        renderItem={({ item, index }) => <Enter i={Math.min(index, 8)}>{item[0]!.t === 'card' ? <Columns>{item.map((b, i) => <BlockView key={i} b={b} run={run} />)}</Columns> : <BlockView b={item[0]!} run={run} />}</Enter>}
      />
      <Sheet open={stepUp} onClose={() => setStepUp(false)} title="Confirm your second step">
        <View style={{ gap: space.m }}>
          <P>Money actions need your second step within the last 15 minutes, as on the website. Sign in again to continue.</P>
          <Button title="Sign in again" onPress={async () => { const ok = await onStepUp(); setStepUp(false); if (ok) load(); }} />
          <Button title="Not now" kind="quiet" onPress={() => setStepUp(false)} />
        </View>
      </Sheet>
    </>
  );
}
