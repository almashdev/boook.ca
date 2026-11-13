import 'server-only';
import { signRequest } from '@almash/kit/internal';
import { HubKeys, type JtiStore } from '@almash/kit/sso';
import { rpc } from '@/lib/db/repo';
import { env } from './env';

let keys: HubKeys | null = null;
export const hubKeys = (): HubKeys => (keys ??= new HubKeys(env('HUB_INTERNAL_URL') ?? 'http://hub.invalid'));
export const jtiStore: JtiStore = { remember: (jti, expiresAt) => rpc<boolean>('sso_jti_remember', { p_jti: jti, p_expires: expiresAt.toISOString() }) };

/** A signed call from this site to the hub on the private network. */
export async function hubPost(path: string, body: unknown): Promise<unknown> {
  const hub = env('HUB_INTERNAL_URL'), keyId = env('HUB_KEY_ID'), secret = env('HUB_KEY_SECRET');
  if (!hub || !keyId || !secret) throw new Error('hub not configured');
  const text = JSON.stringify(body);
  const r = await fetch(hub.replace(/\/$/, '') + path, { method: 'POST', body: text, signal: AbortSignal.timeout(5000),
    headers: { 'content-type': 'application/json', ...signRequest({ keyId, secret, method: 'POST', pathAndQuery: path, body: text }) } });
  if (!r.ok) throw new Error(`hub answered ${r.status}`);
  return r.json();
}
