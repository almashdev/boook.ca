import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useIsFocused } from '@react-navigation/native';
import * as SecureStore from 'expo-secure-store';
import { randomUUID } from 'expo-crypto';
import { browserMark, contactFrom, GATE_DAYS, GATE_OFF, gateWords, photoLocked, reachable, type Contact, type GateRules } from '@almash/kit/leads';
import { PhoneBox } from '@almash/kit/native-app/PhoneBox';
import { boxRules } from '../../../../../src/features/leads/words';
import { getToken } from '../../session';
import { flows, useGo } from './flowsApi';

// Kit leads in the app (REQ-123), the same rules as the website: a name, email or phone is saved when the person leaves the field,
// nothing else that is typed; after the free photos one box asks for a mobile number, with Skip for now.
const MARK = 'boook.lead.mark', GIVEN = 'boook.lead.given', WORDS = gateWords('BOOOK');
let id: Promise<string> | null = null, skipped = false, rules: GateRules | null = null;
/** One random mark for this phone. It says nothing about the person. */
const mark = () => (id ??= (async () => {
  const have = browserMark(await SecureStore.getItemAsync(MARK).catch(() => null));
  if (have) return have;
  const v = randomUUID(); await SecureStore.setItemAsync(MARK, v).catch(() => {}); return v;
})());
const send = async (body: Record<string, unknown>) => flows.lead({ ...body, mark: await mark() });
// one call at a time, in order: a save on its way never arrives after "sent"
let line: Promise<unknown> = Promise.resolve();
const queue = (body: Record<string, unknown>) => { line = line.then(() => send(body)).catch(() => undefined); };
const last = new Map<string, string>();

/** The person left a contact field. `about` is the page the form is about. */
export function captureTyped(form: string, values: { name?: string; email?: string; phone?: string }, about: string): void {
  const c: Contact = contactFrom((k) => values[k as keyof typeof values]), key = JSON.stringify([c, about]);
  if (!reachable(c) || last.get(form) === key) return;
  last.set(form, key); queue({ op: 'typed', form, about, ...c });
}
/** The form went through: nobody follows up on it. What was typed stays known, so a field that is left afterwards is not saved again. */
export function captureSent(form: string): void { queue({ op: 'sent', form }); }

/** A business page or a listing read for a long while: a lead for someone we already know, as on the website. The server says who that is. */
export function useLook(about: string | null, seconds = 90): void {
  const shown = useIsFocused(), done = useRef<string | null>(null);
  useEffect(() => {
    if (!about || !shown || done.current === about) return;
    const t = setTimeout(() => { done.current = about; queue({ op: 'look', about }); }, seconds * 1000);
    return () => clearTimeout(t);
  }, [about, shown, seconds]);
}

async function passed(): Promise<boolean> {
  if (skipped || (await getToken())) return true;
  return Number((await SecureStore.getItemAsync(GIVEN).catch(() => null)) ?? 0) > Date.now() - GATE_DAYS * 86_400_000;
}
/** `ask(i, go, back)` runs go at once for a free photo; for the others it calls back, asks, and then runs go. Draw `box` once. */
export function usePhotoBox(total: number, about?: string): { ask: (i: number, go: () => void, back?: () => void) => void; box: (leave?: () => void) => ReactNode } {
  const nav = useGo(), busy = useRef(false);
  const [go, setGo] = useState<(() => void) | null>(null);
  const ask = useCallback((i: number, then: () => void, back?: () => void) => {
    if (total <= 1 || i === 0 || !about || skipped) return then();
    if (busy.current) return back?.();
    busy.current = true;
    (async () => {
      if (!rules) { const s = await flows.site(); if (s.ok) rules = boxRules(s.data.phone_box); }
      const r = rules ?? GATE_OFF;   // unreachable: nobody is stopped by our own fault
      if (!photoLocked(i, total, r) || (await passed())) return then();
      back?.(); setGo(() => then); queue({ op: 'count', kind: 'photos', e: 'shown' });
    })().catch(then).finally(() => { busy.current = false; });
  }, [total, about]);
  const end = (then?: (() => void) | null) => { setGo(null); then?.(); };
  const box = (leave?: () => void) => (go ? <PhoneBox open kind="photos" words={WORDS}
    onPhone={async (phone, offers) => {
      const r = await send({ op: 'phone', kind: 'photos', phone, offers, about });
      if (!r.ok) return r.code === 'offline' ? WORDS.failed : r.error;
      await SecureStore.setItemAsync(GIVEN, String(Date.now())).catch(() => {}); skipped = true; end(go); return null;
    }}
    onSkip={rules?.skip ? () => { skipped = true; queue({ op: 'count', kind: 'photos', e: 'skipped' }); end(go); } : undefined}
    onSignIn={() => { end(); leave?.(); nav('/account/sign-in'); }}
    onClose={() => { queue({ op: 'count', kind: 'photos', e: 'closed' }); end(); }} /> : null);
  return { ask, box };
}
