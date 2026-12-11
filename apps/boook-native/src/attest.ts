// App attestation on the phone (Apple App Attest, Google Play Integrity). Pure logic: the native calls and the stored key
// come in through `deps`, so node --test runs it. The real deps are in attest-native.ts. Server: src/server/mobile/attest.ts.
export type Client = { get: <T>(path: string) => Promise<Answer<T>>; post: <T>(path: string, body?: unknown) => Promise<Answer<T>> };
type Answer<T> = { ok: true; data: T } | { ok: false; error: string; code: string };
export type Proof = { platform: 'ios'; nonce: string; key_id: string; assertion: string } | { platform: 'android'; nonce: string; token: string };
export interface Nonce { nonce: string; expires_in: number; required: boolean; play_project: string | null }

export interface Native {
  platform: 'ios' | 'android';
  supported: () => Promise<boolean>;
  keyId: { get: () => Promise<string | null>; set: (id: string) => Promise<void> };
  generateKey: () => Promise<string>;
  attestKey: (keyId: string, challenge: string) => Promise<string>;
  assertion: (keyId: string, challenge: string) => Promise<string>;
  prepareProvider: (project: string) => Promise<void>;
  integrityToken: (hash: string) => Promise<string>;
}

export type Result = { ok: true; proof: Proof | null } | { ok: false; error: string };
export const NOT_REAL = 'We could not confirm this is the BOOOK app on your phone. Update BOOOK from the store, then try again.';
export const NO_NET = 'We could not reach BOOOK. Check your connection and try again. What you typed is still here.';

/** A proof for one form, or `proof: null` when the server does not ask for one. Never throws. */
export async function prove(c: Client, n: Native): Promise<Result> {
  try {
    const first = await c.get<Nonce>('/attest/nonce');
    if (!first.ok) return { ok: false, error: first.code === 'offline' ? NO_NET : first.error };
    if (!first.data.required) return { ok: true, proof: null };
    if (!(await n.supported())) return { ok: false, error: NOT_REAL };
    if (n.platform === 'android') {
      if (!first.data.play_project) return { ok: false, error: NOT_REAL };
      await n.prepareProvider(first.data.play_project);
      return { ok: true, proof: { platform: 'android', nonce: first.data.nonce, token: await n.integrityToken(first.data.nonce) } };
    }
    let keyId = await n.keyId.get();
    let nonce = first.data.nonce;
    if (!keyId) {
      keyId = await n.generateKey();
      const attestation = await n.attestKey(keyId, nonce);
      const reg = await c.post('/attest/register', { key_id: keyId, attestation, nonce });
      if (!reg.ok) return { ok: false, error: reg.code === 'offline' ? NO_NET : reg.error };
      await n.keyId.set(keyId);
      const next = await c.get<Nonce>('/attest/nonce'); // the first nonce is spent on the attestation
      if (!next.ok) return { ok: false, error: next.code === 'offline' ? NO_NET : next.error };
      nonce = next.data.nonce;
    }
    return { ok: true, proof: { platform: 'ios', nonce, key_id: keyId, assertion: await n.assertion(keyId, nonce) } };
  } catch { return { ok: false, error: NOT_REAL }; }
}
