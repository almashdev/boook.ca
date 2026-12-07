import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { createClient } from '@almash/kit/native-app/api-core';
import { createAdminApi } from '../../api-admin';

// The Admin session token (staff sign-in with the second step, or break-glass) lives in the Keychain or Keystore only,
// apart from a guest's token. Swap point: when the staff sign-in slice stores its token, point KEY at its key.
const KEY = 'boook.staff';
const opts: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
let cached: string | null | undefined;
export async function getAdminToken(): Promise<string | null> { if (cached === undefined) cached = await SecureStore.getItemAsync(KEY, opts); return cached; }
export async function setAdminToken(t: string | null): Promise<void> { cached = t; if (t) await SecureStore.setItemAsync(KEY, t, opts); else await SecureStore.deleteItemAsync(KEY, opts); }
const extra = (Constants.expoConfig?.extra ?? {}) as { apiBase?: string; build?: number };
export const adminApi = createAdminApi(createClient(extra.apiBase ?? 'https://boook.ca/api/m/v1', extra.build ?? 1, 'x-boook-build', getAdminToken));
