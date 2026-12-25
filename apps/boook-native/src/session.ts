import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { createApi } from './api';
import { netFetch } from './net';

// The token lives in the Keychain or Keystore only (never AsyncStorage), readable only while the phone is unlocked.
const KEY = 'boook.token';
const LOCK = 'boook.biometric';
const opts: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
let cached: string | null | undefined;
export async function getToken(): Promise<string | null> { if (cached === undefined) cached = await SecureStore.getItemAsync(KEY, opts); return cached; }
export async function setToken(t: string | null): Promise<void> { cached = t; if (t) await SecureStore.setItemAsync(KEY, t, opts); else await SecureStore.deleteItemAsync(KEY, opts); }

/** Told when a sign-in happens outside the sign-in screen (the claim link of a business): App.tsx reads who is signed in again. */
let told: (() => void) | null = null;
export const onSignIn = (f: (() => void) | null): void => { told = f; };
export async function signIn(token: string): Promise<void> { await setToken(token); told?.(); }
/** Where to go after the sign-in: the page that asked for it, or the `next` of the emailed link. Only a path of our own. */
let next: string | null = null;
export const goNext = (path: string | null | undefined): void => { if (path && /^\/[A-Za-z0-9][A-Za-z0-9/_-]*$/.test(path)) next = path; };
export const takeNext = (): string | null => { const n = next; next = null; return n; };

const extra = (Constants.expoConfig?.extra ?? {}) as { apiBase?: string; build?: number };
const apiBase = extra.apiBase ?? 'https://boook.ca/api/m/v1';
/** The website this app talks to. */
export const siteOrigin = new URL(apiBase).origin;
export const api = createApi(apiBase, extra.build ?? 1, getToken, netFetch as never);
export const platform: 'ios' | 'android' = Platform.OS === 'android' ? 'android' : 'ios';

/** Face ID or fingerprint unlock, when the member turned it on in Settings. */
export const biometricOn = async () => (await SecureStore.getItemAsync(LOCK)) === '1';
export async function setBiometric(on: boolean): Promise<boolean> {
  if (on) {
    const ok = (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
    if (!ok) return false;
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Turn on unlock for BOOOK' });
    if (!r.success) return false;
  }
  await SecureStore.setItemAsync(LOCK, on ? '1' : '0');
  return true;
}
export async function unlock(): Promise<boolean> {
  if (!(await biometricOn())) return true;
  const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock BOOOK', fallbackLabel: 'Use passcode' });
  return r.success;
}
