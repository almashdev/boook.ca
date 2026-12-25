// The native app's API, version 1 (/api/m/v1). One list of routes, shared by the route handler, the contract test and
// the app (apps/boook-native/src/api.ts mirrors these names). Pure code: no server or database import.
//
// Auth: the same session as the site's account (64 hex characters, only its hash in the database), minted when the
// app opens the emailed sign-in link. It travels as a bearer token; cookies are never read on these routes, so a
// cross-site page cannot ride a browser session into them. There is no JWT, so no algorithm to confuse.

import { ROUTES as CONTENT } from './routes/content.ts';
import { ROUTES as FLOWS } from './routes/flows.ts';
import { ROUTES as ACCOUNT } from './routes/account.ts';
import { ROUTES as STAFF } from './routes/staff.ts';
import { ROUTES as ADMIN } from './routes/admin.ts';
import { ROUTES as ATTEST } from './routes/attest.ts';
import { ROUTES as LISTINGS } from './routes/listings.ts';

export const MOBILE_API_VERSION = 1;
/** The oldest app build this server still serves; an older app shows "Update BOOOK". */
export const MOBILE_MIN_BUILD = 1;

export type Method = 'GET' | 'POST';
export interface MobileRoute { method: Method; path: string; auth: 'guest' | 'public' | 'staff'; perMinute: number; what: string }

export const MOBILE_ROUTES: readonly MobileRoute[] = [
  { method: 'GET', path: '/meta', auth: 'public', perMinute: 60, what: 'API version, oldest supported build, links' },
  { method: 'POST', path: '/client-error', auth: 'public', perMinute: 5, what: 'A fault in the app, for Site health: the screen and the error, no personal details' },
  { method: 'POST', path: '/auth/start', auth: 'public', perMinute: 6, what: 'Email a sign-in link that opens the app' },
  { method: 'POST', path: '/auth/link', auth: 'public', perMinute: 10, what: 'The emailed link to a session token' },
  { method: 'POST', path: '/auth/sign-out', auth: 'guest', perMinute: 30, what: 'Ends this session' },
  { method: 'GET', path: '/me', auth: 'guest', perMinute: 120, what: 'The person, data checks, pending terms' },
  { method: 'GET', path: '/places', auth: 'public', perMinute: 60, what: 'Places to stay' },
  { method: 'GET', path: '/places/:id', auth: 'public', perMinute: 120, what: 'One place by its slug' },
  { method: 'GET', path: '/stays', auth: 'guest', perMinute: 120, what: 'My stays' },
  { method: 'GET', path: '/stays/:id', auth: 'guest', perMinute: 120, what: 'One stay: details, check-in when open, charges, tip' },
  { method: 'GET', path: '/owner', auth: 'guest', perMinute: 60, what: 'An owner\'s overview (properties, stays, payouts)' },
  { method: 'GET', path: '/updates', auth: 'guest', perMinute: 120, what: 'Account updates, newest first' },
  { method: 'GET', path: '/notifications', auth: 'guest', perMinute: 60, what: 'Notification choices' },
  { method: 'POST', path: '/notifications', auth: 'guest', perMinute: 20, what: 'Save notification choices (locked kinds stay on)' },
  { method: 'POST', path: '/terms/ack', auth: 'guest', perMinute: 20, what: 'One-click "I have read the updated terms"' },
  { method: 'POST', path: '/charges/answer', auth: 'guest', perMinute: 10, what: 'Answer a charge after a stay' },
  { method: 'POST', path: '/push', auth: 'guest', perMinute: 20, what: 'Register this phone for alerts' },
  { method: 'POST', path: '/push/remove', auth: 'guest', perMinute: 20, what: 'Stop alerts on this phone' },
  ...CONTENT, ...FLOWS, ...ACCOUNT, ...STAFF, ...ADMIN, ...ATTEST, ...LISTINGS
];

const ID = /^[A-Za-z0-9_-]{1,120}$/;   // form names carry an underscore
/** The route for a method and a path under /api/m/v1, and the :id it carried. */
export function matchRoute(method: string, path: string): { route: MobileRoute; id: string | null } | null {
  const segs = path.replace(/\/+$/, '').split('/').filter(Boolean);
  if (segs.length === 0 || segs.length > 4) return null;
  for (const r of MOBILE_ROUTES) {
    if (r.method !== method.toUpperCase()) continue;
    const want = r.path.split('/').filter(Boolean);
    if (want.length !== segs.length) continue;
    let id: string | null = null, ok = true;
    for (let i = 0; i < want.length; i++) {
      if (want[i] === ':id') { if (!ID.test(segs[i]!)) { ok = false; break; } id = segs[i]!; }
      else if (want[i] !== segs[i]) { ok = false; break; }
    }
    if (ok) return { route: r, id };
  }
  return null;
}

/** The session from an Authorization header: exactly 64 hex characters, else null. */
export function bearerToken(h: string | null | undefined): string | null {
  const m = /^Bearer ([a-f0-9]{64})$/.exec((h ?? '').slice(0, 80));
  return m ? m[1]! : null;
}
/** A fault the app reports: which screen and which error. Anything of another shape is dropped; ids in the screen's address are cut out. */
export function appFault(where: unknown, message: unknown): { kind: 'crash'; path: string; message: string } | null {
  if (typeof message !== 'string' || !message.trim() || typeof where !== 'string') return null;
  const at = where.split('?')[0]!.replace(/[0-9a-f]{8}-[0-9a-f-]{27}|[0-9a-f]{32,}|BK-\d+/gi, 'id').replace(/[^A-Za-z0-9/_-]+/g, '-').replace(/^[-/]+/, '').slice(0, 80);
  return { kind: 'crash', path: `/app/${at || 'app'}`, message: `In the phone app: ${message.trim().slice(0, 280)}` };
}
/**
 * The one way the site and the app read an email address (checklist 20 and 2): NFKC, trimmed, lower case, plain ASCII
 * only, 254 characters at most; anything else is refused (''), so two look-alike addresses never reach one account.
 * The database reads it the same way (app.email_norm).
 */
export function foldEmail(v: unknown): string {
  const e = typeof v === 'string' ? v.slice(0, 300).normalize('NFKC').trim().toLowerCase() : '';
  return e.length <= 254 && /^[\x21-\x7e]+$/.test(e) && /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(e) ? e : '';
}
/** The sign-in token in an emailed link (64 hex), from the link or the bare token. */
export function linkToken(v: unknown): string | null {
  const s = typeof v === 'string' ? v.slice(0, 300) : '';
  const m = /(?:^|\/account-link\/)([a-f0-9]{64})(?:[?#].*)?$/.exec(s);
  return m ? m[1]! : null;
}

const BLOCKED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
export type NotifyChoice = { email: boolean; push: boolean; text: boolean };
export interface NotifyBody { types: Record<string, NotifyChoice>; frequency: 'instant' | 'daily' | 'weekly'; quiet_on: boolean; quiet_from: string; quiet_until: string }
/** Notification choices from JSON. Keys are checked one by one into a map with no prototype. */
export function readNotify(b: unknown): NotifyBody {
  const o = (b && typeof b === 'object' ? b : {}) as Record<string, unknown>;
  const types = Object.create(null) as Record<string, NotifyChoice>;
  const t = o.types && typeof o.types === 'object' ? (o.types as Record<string, unknown>) : {};
  for (const code of Object.keys(t).slice(0, 40)) {
    if (!/^[a-z]{3,20}$/.test(code) || BLOCKED_KEYS.has(code)) continue;
    const c = (t[code] && typeof t[code] === 'object' ? t[code] : {}) as Record<string, unknown>;
    types[code] = { email: c.email === true, push: c.push === true, text: c.text === true };
  }
  const time = (v: unknown) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '');
  const f = o.frequency === 'daily' || o.frequency === 'weekly' ? o.frequency : 'instant';
  return { types: { ...types }, frequency: f, quiet_on: o.quiet_on === true, quiet_from: time(o.quiet_from), quiet_until: time(o.quiet_until) };
}

/** Every answer is JSON with this shape: ok, then data or the words to show. */
export type MobileAnswer<T> = { ok: true; data: T } | { ok: false; error: string; code: 'auth' | 'not_found' | 'refused' | 'rate' | 'bad_request' | 'update_app' };
