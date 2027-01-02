import { useCallback, useEffect, useMemo, useState } from 'react';
import Constants from 'expo-constants';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { createClient, query, type Answer } from '@almash/kit/native-app/api-core';
import type { Act, Block, Doc, Val } from '../../../../../src/server/mobile/staff/doc.ts';
import { AskSpot, Button, Enter, H1, Note, P, Screen, Skeleton } from '../../ui';
import { deviceId, getToken, goNext, platform, signIn } from '../../session';
import { goto } from '../../nav/router';
import { BlockView, type Files, type Run } from '../Staff/StaffBlocks';
import { bodyFor } from '../Staff/logic';
import { onArrived } from '../../uploads';
import { captureSent, captureTyped, useLook } from './leads';
import { flows } from './flowsApi';
import type { FormId } from '../../api-flows';

// Local businesses and a person's own listings (REQ-119): the business page, posting a listing, the emailed claim link, my
// listings and one listing. The server (src/server/mobile/listings.ts) sends the screen; this draws it and sends the buttons.
const extra = (Constants.expoConfig?.extra ?? {}) as { apiBase?: string; build?: number };
const BASE = extra.apiBase ?? 'https://boook.ca/api/m/v1', BUILD = extra.build ?? 1;
const client = createClient(BASE, BUILD, 'x-boook-build', getToken);
const auth = async (): Promise<Record<string, string>> => { const t = await getToken(); return { 'x-boook-build': String(BUILD), ...(t ? { authorization: `Bearer ${t}` } : {}) }; };
const files: Files = {
  claimDoc: async (id, photo) => {
    const f = new FormData(); f.append('id', id); f.append('photos', photo as unknown as Blob);
    try { return (await (await fetch(`${BASE}/listings/claim-doc`, { method: 'POST', headers: await auth(), body: f })).json()) as Answer<{ added: number }>; }
    catch { return { ok: false, code: 'offline', error: 'No connection. Check your signal and try again.' }; }
  },
  picture: async (id) => ({ uri: `${BASE}/listings/photo/${id}`, headers: await auth() })
};
const SENT: Record<string, string> = {
  supply_request: 'Request sent. We will email you shortly.',
  supply_claim: 'Thank you. If this is an address on the business\'s own website, the link is in your inbox now. If not, our team checks it and answers by email.',
  supply_join: 'Check your email. The link there opens your listing form. It works once, for 30 minutes.'
};

/** `picked`: what the address of a pick by kind carries (the kind, the days, the people). */
export function FlowsListing({ path, picked }: { path: string; picked?: Record<string, string> }) {
  const nav = useNavigation(), shown = useIsFocused();
  const open = useCallback((href: string) => goto(nav as unknown as Parameters<typeof goto>[0], href), [nav]);
  const [doc, setDoc] = useState<Doc | null>(null), [err, setErr] = useState<{ text: string; code: string } | null>(null), [notice, setNotice] = useState<string | null>(null);
  // the answer to a form stands under that form, where the person looks
  const [at, setAt] = useState<string | null>(null);
  const more = picked ? query(picked).replace('?', '&') : '';
  const load = useCallback(async () => {
    const r = await client.get<Doc>(`/listings/screen${query({ path })}${more}`);
    if (r.ok) { setDoc(r.data); setErr(null); } else setErr({ text: r.error, code: r.code });
  }, [path, more]);
  // back from another screen (a new listing, the sign-in) the page reads again
  useEffect(() => { if (shown) Promise.resolve().then(load); }, [shown, load]);
  useEffect(() => onArrived(() => { if (shown) load(); }), [shown, load]);

  useLook(path.startsWith('/find/b/') ? path : null);

  const run: Run = useMemo(() => ({
    ...files, open, refresh: load,
    about: path, left: (a, v) => { if (a.do.startsWith('form:') && a.do !== 'form:gift_order') captureTyped(a.do.slice(5), { name: String(v.name ?? ''), email: String(v.email ?? ''), phone: String(v.phone ?? '') }, path); },
    act: async (a: Act, v: Record<string, Val>) => {
      const { do: what, p } = bodyFor(a, v); setNotice(null); setAt(null);
      if (what.startsWith('form:')) {
        const id = what.slice(5), r = await flows.send(id as FormId, { ...p, guests: Number(p.guests) || undefined, check_out: p.check_out || p.check_in || undefined, path });
        const key = r.ok && id === 'supply_claim' ? (r.data as { key?: string } | null)?.key : undefined;
        const to = r.ok && id === 'gift_order' ? (r.data as { go?: string } | null)?.go : undefined;
        if (to) { open(to); return null; }   // the page to pay the gift card
        if (r.ok) captureSent(id);
        if (key) { open(`/claim/d.${key}`); return null; }   // the answer everybody gets, and a way to send a document
        if (r.ok) { setNotice(SENT[id] ?? 'Sent.'); setAt(a.do); }
        return r.ok ? null : r.error;
      }
      if (what === 'money:said') {
        const r = await flows.invoiceSaid(String(p.token ?? ''));
        if (!r.ok) return r.error;
        await load(); return null;
      }
      if (what === 'pick') {
        const r = await client.post<{ go: string }>('/listings/pick', p);
        if (!r.ok) return r.error;
        open(r.data.go); return null;
      }
      if (what === 'claim_photos') {
        const r = await client.post('/listings/claim', { token: p.token, photos_off: true });
        if (!r.ok) return r.error;
        await load(); return null;
      }
      if (what.startsWith('claim')) {
        const r = await client.post<{ token?: string; go?: string; said?: string }>('/listings/claim', what === 'claim_step' ? { ...p, device: await deviceId(), platform } : { token: p.token, ...({ 'claim:open': { open: true }, claim_again: { again: true }, claim_stop: { stop: true } }[what] ?? { remove: true }) });
        if (!r.ok) return r.error;
        if (r.data.token) { await signIn(r.data.token); open('/account/listings'); }
        else if (r.data.go) open(r.data.go);
        else if (r.data.said) { const words = r.data.said; setDoc((d) => (d ? { ...d, lead: words, blocks: [] } : d)); }
        else { setDoc((d) => (d ? { ...d, title: 'Your page is off the site', lead: 'We will not write to you again. If you change your mind, you can add your business yourself at any time.', blocks: [] } : d)); }
        return null;
      }
      const r = await client.post<{ go?: string }>('/listings/act', { do: what, p });
      if (!r.ok) return r.error;
      if (r.data.go) open(r.data.go); else { setNotice('Saved.'); await load(); }
      return null;
    }
  }), [open, load, path]);

  if (!doc) return (
    <Screen>{!err ? <Skeleton lines={6} /> : err.code === 'auth'
      ? <><H1>Your listings</H1><P>Sign in with your email to see them.</P><Button title="Sign in" onPress={() => { goNext(path); open('/account'); }} /><Button kind="quiet" title="Post a listing" onPress={() => open('/post-a-listing')} /></>
      : <><Note kind="bad">{err.text}</Note><Button title="Try again" onPress={load} /></>}</Screen>);
  const has = (b: Block, what: string): boolean => (b.t === 'form' ? b.act.do === what : b.t === 'card' && b.body.some((x) => has(x, what)));
  return (
    <Screen ask={doc.ask}>
      <Enter><H1>{doc.title}</H1></Enter>
      {doc.lead ? <P quiet>{doc.lead}</P> : null}
      {err ? <Note kind="warn">{err.text}</Note> : null}
      {notice && !at ? <Note kind="ok">{notice}</Note> : null}
      {doc.blocks.map((b, i) => {
        const block = <BlockView key={`${doc.path}-${i}`} b={b} run={run} />, said = notice && at && has(b, at) ? <Note key={`said-${i}`} kind="ok">{notice}</Note> : null;
        return doc.ask && has(b, doc.ask.form) ? <AskSpot key={`${doc.path}-${i}`}>{block}{said}</AskSpot> : said ? [block, said] : block;
      })}
    </Screen>
  );
}
