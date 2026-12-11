import Constants from 'expo-constants';
import { useLinkTo } from '@react-navigation/native';
import { createClient, type Answer } from '@almash/kit/native-app/api-core';
import { createFlowsApi } from '../../api-flows';
import { getToken } from '../../session';
import { Platform } from 'react-native';
import { attestBody } from '@almash/kit/attest/rn';

// The flows API on the same base, build header and keychain token as the rest of the app.
const extra = (Constants.expoConfig?.extra ?? {}) as { apiBase?: string; build?: number };
const BASE = extra.apiBase ?? 'https://boook.ca/api/m/v1', BUILD = extra.build ?? 1;
const client = createClient(BASE, BUILD, 'x-boook-build', getToken);
type Challenge = { required: boolean; challenge: string | null; play_project: string | null };
const NOT_REAL = 'We could not confirm this is the BOOOK app on your phone. Update BOOOK from the store, then try again.';
const NO_NET = 'We could not reach BOOOK. Check your connection and try again. What you typed is still here.';

/** A public form: where the server asks for it, the phone proves it is the real app over this exact body (kit attest), sent in the x-attest header. */
async function sendForm(path: string, body: unknown): Promise<Answer<unknown>> {
  const first = await client.get<Challenge>('/attest/challenge?purpose=form');
  if (!first.ok) return first.code === 'offline' ? { ok: false, code: 'offline', error: NO_NET } : first;
  if (!first.data.required) return client.post(path, body);
  const text = JSON.stringify(body);
  let proof;
  try {
    proof = await attestBody({
      platform: Platform.OS === 'android' ? 'android' : 'ios', storeKey: 'boook.attest', cloudProjectNumber: first.data.play_project ?? undefined,
      challenge: async (purpose) => { const r = await client.get<Challenge>(`/attest/challenge?purpose=${purpose}`); if (!r.ok || !r.data.challenge) throw new Error('challenge'); return r.data.challenge; },
      register: async (r) => (await client.post('/attest/register', r)).ok
    }, text);
  } catch { return { ok: false, code: 'refused', error: NOT_REAL }; }
  try {
    const r = await fetch(`${BASE}${path}`, { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json', 'x-boook-build': String(BUILD), 'x-attest': JSON.stringify(proof) }, body: text });
    const j = (await r.json().catch(() => null)) as Answer<unknown> | null;
    return j && typeof j === 'object' && 'ok' in j ? j : { ok: false, code: 'refused', error: 'Something went wrong. Try again.' };
  } catch { return { ok: false, code: 'offline', error: NO_NET }; }
}
export const flows = createFlowsApi(client, sendForm);
/** Opens a path of the site inside the app (any slice's screen, by the deep link config). */
export const useGo = () => { const link = useLinkTo(); return (path: string) => link(path as never); };
