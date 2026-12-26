import * as SecureStore from 'expo-secure-store';
import { createAccountApi, type AccountApi } from '../../api-account';
import { API_BASE, appFetch, BUILD } from '../../kept-net';
import { getToken } from '../../session';

// The investor's session and a partner's key link live in the Keychain or Keystore only, like the guest session.
const opts: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const INV = 'boook.investor', PART = 'boook.partner';
let investor: string | null | undefined;
export async function investorToken(): Promise<string | null> { if (investor === undefined) investor = await SecureStore.getItemAsync(INV, opts); return investor; }
export async function setInvestorToken(t: string | null): Promise<void> { investor = t; if (t) await SecureStore.setItemAsync(INV, t, opts); else await SecureStore.deleteItemAsync(INV, opts); }
export async function partnerKey(): Promise<{ id: string; key: string } | null> {
  const v = await SecureStore.getItemAsync(PART, opts);
  try { const j = v ? (JSON.parse(v) as { id?: string; key?: string }) : null; return j?.id && j.key ? { id: j.id, key: j.key } : null; } catch { return null; }
}
export async function setPartnerKey(k: { id: string; key: string } | null): Promise<void> { if (k) await SecureStore.setItemAsync(PART, JSON.stringify(k), opts); else await SecureStore.deleteItemAsync(PART, opts); }

export const account: AccountApi = createAccountApi(API_BASE, BUILD, getToken, investorToken, appFetch);
