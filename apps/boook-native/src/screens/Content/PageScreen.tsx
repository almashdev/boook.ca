import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshControl, View, type ScrollViewInstance } from 'react-native';
import { useBarTitle } from '@almash/kit/native-app/bar';
import { nice } from '../../words';
import { StickyCta } from './Sticky';
import { Button, Empty, Note, Skeleton, useKeepPlace, useTheme, PageScrollView } from '../../ui';
import { space } from '../../theme';
import type { PageDoc } from '../../api-content';
import { useSavedReload } from '@almash/kit/native-app/saved-files';
import { contentApi } from './contentApi';
import { PageBlocks } from './PageBlocks';
import { ApplyForm } from '../Flows/ApplyForm';

// Every public content page of the site (about, FAQ, guides, notes, cities, rentals, cars, boats, legal...) in one
// native screen: it asks the server for the page's blocks and draws them. Links go through `go` (the in-app router).
const saved = new Map<string, PageDoc>();

export function usePage(path: string) {
  const [doc, setDoc] = useState<PageDoc | null>(saved.get(path) ?? null);
  const [err, setErr] = useState<{ text: string; offline: boolean; missing: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setBusy(true);
    const r = await contentApi.page(path);
    if (r.ok) { saved.set(path, r.data); setDoc(r.data); setErr(null); }
    else setErr({ text: r.error, offline: r.code === 'offline', missing: r.code === 'not_found' });
    setBusy(false);
  }, [path]);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  useSavedReload(true, load);
  return { doc, err, busy, load };
}

export function PageScreen({ path, go }: { path: string; go: (href: string) => void }) {
  const { c } = useTheme();
  const { doc, err, busy, load } = usePage(path);
  // the page's own first heading names it; without one the bar does from the start
  useBarTitle(doc?.title ? nice(doc.title) : null, !!doc?.blocks.some((b) => b.type === 'hero' && b.title));
  const [away, setAway] = useState(false);
  const box = useRef<ScrollViewInstance>(null); const keep = useKeepPlace((y) => box.current?.scrollTo({ y, animated: false }));
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
    <PageScrollView box={box} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive" onContentSizeChange={keep.onContentSizeChange} onScroll={(e) => { keep.onScroll(e); const a = e.nativeEvent.contentOffset.y > 240; if (a !== away) setAway(a); }} inner={{ padding: space.l, gap: space.l, paddingBottom: doc?.sticky ? 96 : space.xxl }} refreshControl={<RefreshControl refreshing={busy && !!doc} onRefresh={load} />}>
      {err && doc ? <Note kind="warn">{err.offline ? 'No connection. Showing the copy saved on this phone.' : err.text}</Note> : null}
      {!doc && !err ? <View style={{ gap: space.xl }}><Skeleton lines={2} /><Skeleton lines={4} /><Skeleton lines={3} /></View> : null}
      {!doc && err ? (
        <View style={{ gap: space.m }}>
          <Empty title={err.missing ? 'This page is not available' : err.offline ? 'No connection' : 'This page could not load'} body={err.text} />
          {err.missing ? null : <Button title="Try again" onPress={load} busy={busy} />}
        </View>
      ) : null}
      {doc && doc.blocks.length === 0 ? <Empty title={doc.title || 'Nothing here yet'} body="This page has no content to show yet." /> : null}
      {doc ? <PageBlocks blocks={doc.blocks} go={go} /> : null}
      {doc && path === '/partners' ? <ApplyForm kind="partner" /> : null}
      {doc && doc.blocks.length > 0 && doc.blocks.every((b) => b.type === 'hero' || b.type === 'breadcrumb') ? <Empty title="Nothing here yet" body="New ones show here as soon as they are out." /> : null}
    </PageScrollView>
    {doc?.sticky ? <StickyCta cta={doc.sticky} shown={away} go={go} /> : null}
    </View>
  );
}
