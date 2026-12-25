import type { GlanceRead } from './api';
import type { UploadKind } from './screens/Staff/logic';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { createClient, query, type Answer } from '@almash/kit/native-app/api-core';
import { netFetch } from './net';
import type { Doc, Val } from '../../../src/server/mobile/staff/doc';
import type { Role } from '../../../src/server/mobile/staff/doc';

// The staff API client (server: src/server/mobile/staff.ts). The staff session token is its own Keychain item, kept
// apart from the guest token, readable only while the phone is unlocked, and never written anywhere else.
const KEY = 'boook.staff.token';
const opts: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
let cached: string | null | undefined;
export async function getStaffToken(): Promise<string | null> { if (cached === undefined) cached = await SecureStore.getItemAsync(KEY, opts); return cached; }
export async function setStaffToken(t: string | null): Promise<void> { cached = t; if (t) await SecureStore.setItemAsync(KEY, t, opts); else await SecureStore.deleteItemAsync(KEY, opts); }

const extra = (Constants.expoConfig?.extra ?? {}) as { apiBase?: string; build?: number };
const BASE = extra.apiBase ?? 'https://boook.ca/api/m/v1';
const BUILD = extra.build ?? 1;
const client = createClient(BASE, BUILD, 'x-boook-build', getStaffToken, netFetch as never);

export type StaffMenu = { id: string; name: string | null; role: Role; tabs: Array<{ id: string; label: string; path: string }>; more: Array<{ label: string; path: string }>; grace: boolean; step_up_ok: boolean };
export type ActResult = { go?: string; call_url?: string };
export type StepUp = { step_up?: boolean };
export const staffApi = {
  start: () => client.post<{ verifier: string; state: string; url: string; fresh_url: string }>('/staff/auth/start'),
  redeem: (code: string, verifier: string) => client.post<{ token: string; role: Role; expires_in_hours: number }>('/staff/auth/redeem', { code, verifier, device: `${Platform.OS} app` }),
  signOut: () => client.post<Record<string, never>>('/staff/auth/sign-out'),
  glance: (p: object) => client.post<GlanceRead>('/staff/glance', p),
  glanceCard: (c: object) => client.post<{ ok: boolean }>('/staff/glance/card', c),
  menu: () => client.get<StaffMenu>('/staff/menu'),
  screen: (path: string) => client.get<Doc>(`/staff/screen${query({ path })}`),
  act: (d: string, p: Record<string, Val>) => client.post<ActResult>('/staff/act', { do: d, p }) as Promise<Answer<ActResult> & StepUp>,
  /** Photos from the camera or library, as multipart, with the bearer session (the site's own routes read a cookie). */
  async upload(kind: UploadKind, id: string, files: Array<{ uri: string; name: string; type: string }>, damage = false): Promise<Answer<{ added: number }>> {
    const token = await getStaffToken();
    const f = new FormData();
    f.append('id', id); if (damage) f.append('kind', 'damage_photo');
    for (const p of files) f.append('photos', { uri: p.uri, name: p.name, type: p.type } as unknown as Blob);
    try {
      const r = await netFetch(`${BASE}/staff/upload${query({ kind })}`, { method: 'POST', headers: { authorization: `Bearer ${token ?? ''}`, 'x-boook-build': String(BUILD) }, body: f });
      return (await r.json()) as Answer<{ added: number }>;
    } catch { return { ok: false, code: 'offline', error: 'No connection. Check your signal and try again.' }; }
  },
  /** A stored file as an image source: the bearer session travels in the header. */
  async fileSource(id: string, base: string): Promise<{ uri: string; headers?: Record<string, string> }> {
    const token = await getStaffToken();
    return { uri: `${BASE}/staff/file/${id}${base === 'photos' ? `${id.includes('?') ? '&' : '?'}of=photo` : ''}`, headers: { authorization: `Bearer ${token ?? ''}`, 'x-boook-build': String(BUILD) } };
  }
};
