// Pure checks for the account slice (no server or database import, so node --test runs them).
export class Problem extends Error {}
export const STAY = /^BK-\d{4,9}$/;
export const CHARGE = /^BKC-\d{4,9}$/;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const INVESTOR_TOKEN = /^[A-Za-z0-9_-]{43}$/;
export const PARTNER_KEY = /^[a-f0-9]{64}$/;

/** Reads a string field, trimmed and cut to `max`. */
export const str = (b: Record<string, unknown>, k: string, max = 2000): string => (typeof b[k] === 'string' ? (b[k] as string).trim().slice(0, max) : '');
/** A field that may arrive as text or number (the site's forms send text). */
export const text = (b: Record<string, unknown>, k: string, max = 40): string => (typeof b[k] === 'number' && Number.isFinite(b[k]) ? String(b[k]) : str(b, k, max));
/** The investor's session from an Authorization header: 43 base64url characters. */
export function investorBearer(h: string | null | undefined): string | null {
  const m = /^Bearer ([A-Za-z0-9_-]{43})$/.exec((h ?? '').slice(0, 60));
  return m ? m[1]! : null;
}
/** The investor's emailed link or bare token (43 characters). */
export function investorLinkToken(v: unknown): string | null {
  const s = typeof v === 'string' ? v.slice(0, 400) : '';
  const m = /(?:^|\/investor\/in\/)([A-Za-z0-9_-]{43})(?:[?#].*)?$/.exec(s);
  return m ? m[1]! : null;
}
/** Digits of a bank account number: 7 to 12, else null. */
export function accountDigits(v: unknown): string | null {
  const d = typeof v === 'string' ? v.replace(/\D/g, '') : '';
  return d.length >= 7 && d.length <= 12 ? d : null;
}
/** A birthday as the site's date field sends it. */
export const BIRTHDAY = /^\d{4}-\d{2}-\d{2}$/;
