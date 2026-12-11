import 'server-only';
import { addressKey } from '@almash/kit/security';
import { rpc } from '@/lib/db/repo';
import { env, rateIp } from '../env';
import type { Handler } from './kit';
import { body, fail, json } from './kit';
import { issueNonce, registerKey, required } from './attest/index';
import { nonceOk, REFUSED } from './attest/rules';

// The two attestation routes of the native app (routes in src/features/mobile/routes/attest.ts). The proof itself
// travels with the form (src/server/mobile/flows.ts); here the app asks for a nonce and registers an iPhone key.
const within = async (req: Request, name: string, max: number) =>
  rpc<boolean>('rate_check', { p_key: `m:${name}:${(await addressKey(rateIp(req.headers), env('VISITOR_SALT') ?? 'local')) ?? 'none'}`, p_max: max, p_window: '1 hour' }).catch(() => false);

export const HANDLERS: Record<string, Handler> = {
  'GET /attest/nonce': async ({ req }) => {
    if (!(await within(req, 'attest:nonce', 60))) return fail('rate', 'Too many tries. Wait a while.', 429);
    const [n, on] = await Promise.all([issueNonce(), required()]);
    return json({ ok: true, data: { ...n, required: on } });
  },
  'POST /attest/register': async ({ req }) => {
    if (!(await within(req, 'attest:register', 10))) return fail('rate', 'Too many tries. Wait a while.', 429);
    const b = await body(req);
    const key_id = typeof b.key_id === 'string' && /^[A-Za-z0-9+/=]{20,100}$/.test(b.key_id) ? b.key_id : null;
    const attestation = typeof b.attestation === 'string' && b.attestation.length <= 12000 && /^[A-Za-z0-9+/=]+$/.test(b.attestation) ? b.attestation : null;
    if (!key_id || !attestation || !nonceOk(b.nonce)) return fail('bad_request', REFUSED, 400);
    return (await registerKey({ key_id, attestation, nonce: b.nonce })) ? json({ ok: true, data: {} }) : fail('refused', REFUSED, 403);
  }
};
