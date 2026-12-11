import 'server-only';
import { checkRequest, makeChallenge, register, type Config, type Proof } from '@almash/kit/attest';
import { attestRequired, pgKeyStore } from '@almash/kit/attest/pg';
import { addressKey } from '@almash/kit/security';
import { rpc } from '@/lib/db/repo';
import { env, rateIp } from '../env';
import type { Handler } from './kit';
import { body, fail, json } from './kit';

// Native form attestation (kit @almash/kit/attest): the phone proves it is the real BOOOK app on a real device. Routes in
// src/features/mobile/routes/attest.ts; the proof travels with each public form in the x-attest header over the exact body.
export const REFUSED = 'We could not confirm this is the BOOOK app on your phone. Update BOOOK from the store, then try again.';
const csv = (v: string | undefined) => (v ? v.split(',').map((x) => x.trim()).filter(Boolean) : undefined);

function config(): Config | null {
  const secret = env('ATTEST_SECRET'), iosAppId = env('ATTEST_APPLE_APP_ID'), root = env('ATTEST_APPLE_ROOT_PEM'), androidPackage = env('ATTEST_PLAY_PACKAGE');
  if (!secret || secret.length < 32 || !iosAppId || !root || !androidPackage) return null;
  let serviceAccount: Config['serviceAccount'];
  try { const sa = env('ATTEST_PLAY_SERVICE_ACCOUNT'); serviceAccount = sa ? JSON.parse(sa) : undefined; } catch { serviceAccount = undefined; }
  return { secret, iosAppId, appleRootPem: root.replace(/\\n/g, '\n'), allowDevelopment: env('ATTEST_APPLE_ENV') === 'development', androidPackage, androidCerts: csv(env('ATTEST_PLAY_CERTS')), serviceAccount,
    store: pgKeyStore((fn, args) => (rpc as (f: string, a?: Record<string, unknown>) => Promise<never>)(fn, args)) };
}

/** Does the app's form need a proof? Setting app_attest: on, off, or auto (live unless APP_ENV is dev, test or staging; an unset APP_ENV counts as live). */
export async function attestOn(): Promise<boolean> {
  const s = await rpc<unknown>('setting', { p_key: 'app_attest' }).catch(() => null);
  return attestRequired(s, env('APP_ENV'));
}

const readProof = (h: string | null): Proof | null => {
  if (!h || h.length > 20000) return null;
  try {
    const p = JSON.parse(h) as Record<string, unknown>;
    if (typeof p.challenge !== 'string' || p.challenge.length > 200) return null;
    if (p.platform === 'ios' && typeof p.keyId === 'string' && typeof p.assertion === 'string') return { platform: 'ios', keyId: p.keyId, assertion: p.assertion, challenge: p.challenge };
    if (p.platform === 'android' && typeof p.token === 'string') return { platform: 'android', token: p.token, challenge: p.challenge };
  } catch { /* not JSON */ }
  return null;
};

/** True when the request's x-attest proof is valid for this exact body string. */
export async function proofOk(req: Request, rawBody: string): Promise<boolean> {
  const cfg = config(), proof = readProof(req.headers.get('x-attest'));
  if (!cfg || !proof) return false;
  const r = await checkRequest(cfg, proof, rawBody).catch(() => ({ ok: false as const, code: 'error' }));
  if (!r.ok) console.warn(`attest: refused (${r.code})`);
  return r.ok;
}

const within = async (req: Request, name: string, max: number) =>
  rpc<boolean>('rate_check', { p_key: `m:${name}:${(await addressKey(rateIp(req.headers), env('VISITOR_SALT') ?? 'local')) ?? 'none'}`, p_max: max, p_window: '1 hour' }).catch(() => false);

export const HANDLERS: Record<string, Handler> = {
  'GET /attest/challenge': async ({ req, url }) => {
    if (!(await within(req, 'attest:challenge', 120))) return fail('rate', 'Too many tries. Wait a while.', 429);
    const purpose = url.searchParams.get('purpose') === 'register' ? 'register' : 'form';
    const cfg = config(), required = await attestOn();
    if (required && !cfg) return fail('refused', 'This check is not ready yet. Please try again later or write to us by email.', 503);
    return json({ ok: true, data: { required, challenge: cfg ? makeChallenge(cfg.secret, purpose) : null, play_project: env('ATTEST_PLAY_PROJECT') ?? null } });
  },
  'POST /attest/register': async ({ req }) => {
    if (!(await within(req, 'attest:register', 10))) return fail('rate', 'Too many tries. Wait a while.', 429);
    const b = await body(req), cfg = config();
    const keyId = typeof b.keyId === 'string' && /^[A-Za-z0-9+/=_-]{20,100}$/.test(b.keyId) ? b.keyId : null;
    const attestation = typeof b.attestation === 'string' && b.attestation.length <= 12000 ? b.attestation : null;
    const challenge = typeof b.challenge === 'string' && b.challenge.length <= 200 ? b.challenge : null;
    if (!cfg || !keyId || !attestation || !challenge) return fail('bad_request', REFUSED, 400);
    const r = await register(cfg, { keyId, attestation, challenge }).catch(() => ({ ok: false as const, code: 'error' }));
    return r.ok ? json({ ok: true, data: {} }) : fail('refused', REFUSED, 403);
  }
};
