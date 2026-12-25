import { useEffect, useSyncExternalStore } from 'react';
import * as SecureStore from 'expo-secure-store';
import { getToken } from '../../session';
import { flows } from './flowsApi';
import { savedList } from './logic';

// The saved places of this phone. Signed out, the list lives here only; signed in, it is a copy of the account's list
// (the mark says which), the same rule as the site's src/features/site/saved.ts.
const KEY = 'boook.saved', MARK = 'boook.saved.account';
let list: string[] = [], account = false, ready: Promise<void> | null = null;
const subs = new Set<() => void>();
function put(next: string[], onAccount: boolean) {
  list = savedList(next); account = onAccount;
  subs.forEach((f) => f());
  SecureStore.setItemAsync(KEY, JSON.stringify(list)).catch(() => {});
  SecureStore.setItemAsync(MARK, onAccount ? '1' : '0').catch(() => {});
}
const load = () => (ready ??= (async () => {
  try { list = savedList(JSON.parse((await SecureStore.getItemAsync(KEY)) ?? '[]')); account = (await SecureStore.getItemAsync(MARK)) === '1'; } catch { list = []; }
  subs.forEach((f) => f());
})());
/** Joins the phone's list with the account the first time, then takes the account's; signed out, the account's list leaves the phone. */
export async function syncSaved(): Promise<void> {
  await load();
  if (!(await getToken())) { if (account) put([], false); return; }
  const r = await flows.saveOnAccount(account ? {} : { add: list });
  if (r.ok) put(r.data.slugs, true); else if (r.code === 'auth' && account) put([], false);
}
/** Saves or removes a place; answers with a message when it could not be kept. */
export async function toggleSaved(slug: string): Promise<string | null> {
  await load();
  const before = list, has = list.includes(slug), next = has ? list.filter((s) => s !== slug) : [slug, ...list];
  if (!has && savedList(next).length < next.length) return 'Your list is full. Remove a place first.';
  put(next, account);
  if (!account) return null;
  const r = await flows.saveOnAccount(has ? { remove: [slug] } : { add: [slug] });
  if (r.ok) { put(r.data.slugs, true); return null; }
  put(before, true);
  return r.error;
}
const watch = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
/** Whether the list is kept on the account (signed in) or only on this phone. */
export const useSavedOnAccount = (): boolean => useSyncExternalStore(watch, () => account);
export function useSaved(): string[] {
  useEffect(() => { syncSaved().catch(() => {}); }, []);
  return useSyncExternalStore(watch, () => list);
}
