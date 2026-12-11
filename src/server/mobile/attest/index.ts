import 'server-only';
import { randomBytes } from 'node:crypto';
import { rpc } from '@/lib/db/repo';
import { env, isProduction } from '../../env';
import { AttestRefusal, verifyAssertion, verifyAttestation } from './apple';
import { decodePlayToken, playProblem } from './play';
import { attestRequired, type Proof } from './rules';

// App attestation for the native app's public forms: the phone proves it is the real app, bound to a one-use nonce.
// Real checks need the env vars in docs/apps/attestation.md; outside production ATTEST_FAKE=1 swaps in the fake.
const fake = () => env('ATTEST_FAKE') === '1' && ['dev', 'development', 'test'].includes(env('APP_ENV') ?? '');
const OK = 'fake-ok';

export async function required(): Promise<boolean> {
  const s = await rpc<unknown>('setting', { p_key: 'app_attest' }).catch(() => null);
  return attestRequired(s, !['dev', 'development', 'test', 'staging'].includes(env('APP_ENV') ?? ''));
}

export async function issueNonce(): Promise<{ nonce: string; expires_in: number; play_project: string | null }> {
  const nonce = randomBytes(24).toString('hex');
  await rpc('attest_nonce_issue', { p_nonce: nonce });
  return { nonce, expires_in: 300, play_project: env('ATTEST_PLAY_PROJECT') ?? null };
}
const consumeNonce = (n: string) => rpc<boolean>('attest_nonce_use', { p_nonce: n }).catch(() => false);

const appleConfig = () => { const appId = env('ATTEST_APPLE_APP_ID'), rootPem = env('ATTEST_APPLE_ROOT_PEM'); return appId && rootPem ? { appId, rootPem: rootPem.replace(/\\n/g, '\n'), development: env('ATTEST_APPLE_ENV') === 'development' } : null; };

/** An iPhone key is attested once (the nonce is the challenge). Returns false when anything is wrong. */
export async function registerKey(a: { key_id: string; attestation: string; nonce: string }): Promise<boolean> {
  if (!(await consumeNonce(a.nonce))) return false;
  if (fake()) { if (a.attestation !== OK) return false; await rpc('attest_key_save', { p: { key_id: a.key_id, public_key: OK } }); return true; }
  const cfg = appleConfig();
  if (!cfg) return false;
  try {
    const r = verifyAttestation({ attestation: Buffer.from(a.attestation, 'base64'), keyId: a.key_id, challenge: a.nonce, ...cfg });
    await rpc('attest_key_save', { p: { key_id: a.key_id, public_key: r.publicKey } });
    return true;
  } catch (e) { if (!(e instanceof AttestRefusal) && !(e instanceof RangeError)) console.error('attest: apple check failed'); return false; }
}

/** The proof on a form. True only when the nonce is fresh and unused and the platform's check says yes. */
export async function proofOk(p: Proof): Promise<boolean> {
  if (!(await consumeNonce(p.nonce))) return false;
  if (p.platform === 'ios') {
    const k = await rpc<{ public_key: string; counter: number } | null>('attest_key_get', { p_key_id: p.key_id }).catch(() => null);
    if (!k) return false;
    if (fake()) return p.assertion === OK;
    const cfg = appleConfig();
    if (!cfg) return false;
    try {
      const r = verifyAssertion({ assertion: Buffer.from(p.assertion, 'base64'), challenge: p.nonce, appId: cfg.appId, publicKey: k.public_key, counter: Number(k.counter) });
      return await rpc<boolean>('attest_key_bump', { p: { key_id: p.key_id, counter: r.counter } });
    } catch { return false; }
  }
  if (fake()) return p.token === OK;
  const pkg = env('ATTEST_PLAY_PACKAGE'), sa = env('ATTEST_PLAY_SERVICE_ACCOUNT');
  if (!pkg || !sa) return false;
  try { return playProblem(await decodePlayToken(p.token, pkg, sa), { packageName: pkg, nonce: p.nonce, now: Date.now() }) === null; }
  catch { console.error('attest: play check failed'); return false; }
}
