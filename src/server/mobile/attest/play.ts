import { createSign } from 'node:crypto';

// Google Play Integrity (standard request). The app sends the token; this side asks Google to decode it with a service
// account (key in an environment variable, never in the repo) and checks the verdict against the nonce.
export interface PlayPayload {
  requestDetails?: { requestPackageName?: string; requestHash?: string; timestampMillis?: string | number };
  appIntegrity?: { appRecognitionVerdict?: string; packageName?: string };
  deviceIntegrity?: { deviceRecognitionVerdict?: string[] };
}
/** Why a verdict is not good, or null when it is. The nonce travels as the request hash. */
export function playProblem(p: PlayPayload | null | undefined, want: { packageName: string; nonce: string; now: number }): string | null {
  if (!p) return 'no verdict';
  if (p.requestDetails?.requestPackageName !== want.packageName) return 'package';
  if (p.requestDetails?.requestHash !== want.nonce) return 'nonce';
  const at = Number(p.requestDetails?.timestampMillis);
  if (!Number.isFinite(at) || Math.abs(want.now - at) > 10 * 60_000) return 'old';
  if (p.appIntegrity?.appRecognitionVerdict !== 'PLAY_RECOGNIZED') return 'app';
  if (!p.deviceIntegrity?.deviceRecognitionVerdict?.includes('MEETS_DEVICE_INTEGRITY')) return 'device';
  return null;
}

interface Account { client_email: string; private_key: string }
const b64u = (v: string | Buffer) => Buffer.from(v).toString('base64url');
let cached: { token: string; until: number } | null = null;
async function accessToken(sa: Account): Promise<string> {
  if (cached && cached.until > Date.now() + 60_000) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64u(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/playintegrity', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  const jwt = `${head}.${claim}.${createSign('RSA-SHA256').update(`${head}.${claim}`).sign(sa.private_key).toString('base64url')}`;
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }), signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('play: sign-in refused');
  const j = (await r.json()) as { access_token?: string; expires_in?: number };
  if (!j.access_token) throw new Error('play: no token');
  cached = { token: j.access_token, until: Date.now() + (j.expires_in ?? 3000) * 1000 };
  return j.access_token;
}

/** Asks Google to decode an integrity token. Null when Google refuses it. */
export async function decodePlayToken(token: string, packageName: string, serviceAccountJson: string): Promise<PlayPayload | null> {
  const sa = JSON.parse(serviceAccountJson) as Account;
  const r = await fetch(`https://playintegrity.googleapis.com/v1/${encodeURIComponent(packageName)}:decodeIntegrityToken`, { method: 'POST',
    headers: { authorization: `Bearer ${await accessToken(sa)}`, 'content-type': 'application/json' }, body: JSON.stringify({ integrity_token: token }), signal: AbortSignal.timeout(8000) });
  if (!r.ok) return null;
  return ((await r.json()) as { tokenPayloadExternal?: PlayPayload }).tokenPayloadExternal ?? null;
}
