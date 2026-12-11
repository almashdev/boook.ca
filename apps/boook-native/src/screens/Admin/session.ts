import Constants from 'expo-constants';
import { createClient } from '@almash/kit/native-app/api-core';
import { createAdminApi } from '../../api-admin';
import { getStaffToken, setStaffToken } from '../../api-staff';

// The Admin session token (staff sign-in with the second step, or break-glass) lives in the Keychain or Keystore only,
// apart from a guest's token. Swap point: when the staff sign-in slice stores its token, point KEY at its key.
export const getAdminToken = getStaffToken;
export const setAdminToken = setStaffToken;
const extra = (Constants.expoConfig?.extra ?? {}) as { apiBase?: string; build?: number };
export const adminApi = createAdminApi(createClient(extra.apiBase ?? 'https://boook.ca/api/m/v1', extra.build ?? 1, 'x-boook-build', getAdminToken));
