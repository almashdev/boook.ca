import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type { Native } from './attest';

// The real phone side: Expo's App Integrity module (@expo/app-integrity, loaded only when a form is sent) and the
// Keychain for the attested iPhone key id. Verified on a device build only (App Attest needs a real iPhone).
const KEY = 'boook.attest.key';
const opts: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
const mod = () => import('@expo/app-integrity');

export const native: Native = {
  platform: Platform.OS === 'android' ? 'android' : 'ios',
  supported: async () => (Platform.OS === 'android' ? true : (await mod()).isSupported),
  keyId: { get: () => SecureStore.getItemAsync(KEY, opts), set: (id) => SecureStore.setItemAsync(KEY, id, opts) },
  generateKey: async () => (await mod()).generateKeyAsync(),
  attestKey: async (k, ch) => (await mod()).attestKeyAsync(k, ch),
  assertion: async (k, ch) => (await mod()).generateAssertionAsync(k, ch),
  prepareProvider: async (p) => (await mod()).prepareIntegrityTokenProviderAsync(p),
  integrityToken: async (h) => (await mod()).requestIntegrityCheckAsync(h)
};
