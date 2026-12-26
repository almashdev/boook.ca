import 'server-only';
import { cspHeader } from '@almash/kit/security';
import { env, origin } from './env';

/** Once a day while cards are on (REQ-135): the card page, asked for as a visitor gets it, still has our security header and
 *  carries no script from anywhere else. A change on the way (the proxy in front of the server too) fails the job. */
export async function watchCardPage(): Promise<void> {
  if (!env('AIRWALLEX_CLIENT_ID')) return;
  const r = await fetch(`${origin()}/pay/card/00000000-0000-4000-8000-000000000000`, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
  const got = r.headers.get('content-security-policy') ?? '', nonce = /'nonce-([^']+)'/.exec(got)?.[1] ?? '';
  const want = cspHeader(nonce, { turnstile: true, wasm: false, airwallex: true, upgrade: new URL(origin()).protocol === 'https:' });
  if (!nonce || got.replace(/upgrade-insecure-requests;?\s*/, '').trim().replace(/;$/, '') !== want.replace(/upgrade-insecure-requests;?\s*/, '').trim().replace(/;$/, '')) throw new Error('the security header of the card page is not ours');
  const allowed = new Set([new URL(origin()).origin, 'https://challenges.cloudflare.com', 'https://static.airwallex.com', 'https://checkout.airwallex.com']);
  const other = [...(await r.text()).matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((m) => new URL(m[1]!, origin()).origin).find((o) => !allowed.has(o));
  if (other) throw new Error(`the card page carries a script from ${other}`);
}
