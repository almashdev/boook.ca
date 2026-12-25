'use client';
import { useEffect, useSyncExternalStore } from 'react';
import { cleanSlugs } from '@/lib/cards';

// The saved places of this browser. A visitor's list lives here only; a signed-in guest's list lives on the account and
// this is its copy (the bk-saved-acct mark says which one it is).
const KEY = 'bk-saved', ACCOUNT = 'bk-saved-acct', EVENT = 'bk-saved';
const EMPTY: string[] = [];
let raw: string | null = null, list = EMPTY, synced = false;
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private window: kept for this page only */ } };
function read(): string[] {
  const now = get(KEY);
  if (now !== raw) { raw = now; try { list = cleanSlugs(JSON.parse(now ?? '[]')); } catch { list = EMPTY; } }
  return list;
}
function write(next: string[]) { put(KEY, JSON.stringify(next)); if (get(KEY) === null) list = next; window.dispatchEvent(new Event(EVENT)); }
const subscribe = (fn: () => void) => { window.addEventListener(EVENT, fn); window.addEventListener('storage', fn); return () => { window.removeEventListener(EVENT, fn); window.removeEventListener('storage', fn); }; };

async function post(b: { add?: string[]; remove?: string[] }): Promise<string | null> {
  const r = await fetch('/api/saved', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).catch(() => null);
  const j = (await r?.json().catch(() => null)) as { account?: boolean; slugs?: string[]; error?: string } | null;
  if (!r?.ok || !j) return j?.error ?? 'The place could not be saved. Please try again.';
  if (j.account) { put(ACCOUNT, '1'); write(cleanSlugs(j.slugs)); }
  else if (get(ACCOUNT)) { put(ACCOUNT, null); write([]); }   // signed out: the account's list leaves this browser
  return null;
}
/** Once per page load: joins what this browser holds with the account (first time), or takes the account's list. */
export function syncSaved(): void {
  if (synced) return;
  synced = true;
  void post(get(ACCOUNT) ? {} : { add: read() });
}
/** Saves or removes a place. Answers with a message when it could not be kept. */
export async function toggleSaved(slug: string): Promise<string | null> {
  const has = read().includes(slug);
  if (!has && read().length >= 60) return 'You can keep 60 places. Remove one first.';
  write(has ? read().filter((s) => s !== slug) : [slug, ...read()]);
  return get(ACCOUNT) ? post(has ? { remove: [slug] } : { add: [slug] }) : null;
}
export function useSaved(): string[] {
  useEffect(syncSaved, []);
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}
