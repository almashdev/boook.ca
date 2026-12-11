// Pure rules of app attestation (no server or database import, so node --test runs them).
export type Proof = { platform: 'ios'; nonce: string; key_id: string; assertion: string } | { platform: 'android'; nonce: string; token: string };

const NONCE = /^[a-f0-9]{48}$/;
const B64 = /^[A-Za-z0-9+/_=-]+$/;
const text = (v: unknown, max: number): string | null => (typeof v === 'string' && v.length > 0 && v.length <= max && B64.test(v) ? v : null);
export const nonceOk = (v: unknown): v is string => typeof v === 'string' && NONCE.test(v);

/** The proof a form carries (`attest` in its body), or null when it is not shaped like one. */
export function readProof(v: unknown): Proof | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (!nonceOk(o.nonce)) return null;
  if (o.platform === 'ios') { const key_id = text(o.key_id, 100), assertion = text(o.assertion, 4000); return key_id && assertion ? { platform: 'ios', nonce: o.nonce, key_id, assertion } : null; }
  if (o.platform === 'android') { const token = typeof o.token === 'string' && o.token.length > 0 && o.token.length <= 20000 && /^[A-Za-z0-9._~+/=-]+$/.test(o.token) ? o.token : null; return token ? { platform: 'android', nonce: o.nonce, token } : null; }
  return null;
}

/** Setting `app_attest`: "on", "off" or "auto" (on on the live site, off elsewhere). An unreadable setting counts as "auto". */
/** `live` is true unless APP_ENV is explicitly dev, test or staging: a missing or misspelled value counts as live, so the check fails closed. */
export const attestRequired = (setting: unknown, live: boolean): boolean => (setting === 'on' ? true : live);

export const REFUSED = 'We could not confirm this is the BOOOK app on your phone. Update BOOOK from the store, then try again.';
export const UNAVAILABLE = 'This check is not ready yet. Please try again later or write to us by email.';
