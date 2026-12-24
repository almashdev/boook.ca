import Constants from 'expo-constants';
import { createClient, type Answer } from '@almash/kit/native-app/api-core';
import { netFetch } from '../../net';
import { createAdminApi } from '../../api-admin';
import { getStaffToken, setStaffToken } from '../../api-staff';

// The Admin session token (staff sign-in with the second step, or break-glass) lives in the Keychain or Keystore only,
// apart from a guest's token. Swap point: when the staff sign-in slice stores its token, point KEY at its key.
export const getAdminToken = getStaffToken;
export const setAdminToken = setStaffToken;
const extra = (Constants.expoConfig?.extra ?? {}) as { apiBase?: string; build?: number };
const base = extra.apiBase ?? 'https://boook.ca/api/m/v1', build = extra.build ?? 1;
// Multipart with the Admin bearer token (the kit client sends JSON only). Same answer shape as every other call.
async function upload<T>(path: string, form: FormData): Promise<Answer<T>> {
  const token = await getAdminToken();
  const headers: Record<string, string> = { accept: 'application/json', 'x-boook-build': String(build) };
  if (token) headers.authorization = `Bearer ${token}`;
  try {
    const r = await netFetch(`${base}${path}`, { method: 'POST', headers, body: form });
    const j = (await r.json().catch(() => null)) as Answer<T> | null;
    return j && typeof j === 'object' && 'ok' in j ? j : { ok: false, code: 'refused', error: 'Something went wrong. Try again.' };
  } catch { return { ok: false, code: 'offline', error: 'No connection. Check your signal and try again.' }; }
}
export const adminApi = createAdminApi(createClient(base, build, 'x-boook-build', getAdminToken, netFetch as never), upload);
