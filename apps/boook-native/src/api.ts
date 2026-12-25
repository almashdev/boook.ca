// The BOOOK API client (server contract: src/features/mobile/contract.ts in the site). Pure TypeScript: no React Native
// import, so it runs under node --test. The token is passed in; storage is session.ts's job.

import type { GlanceView } from '@almash/kit/glance';

export const API_VERSION = 1;
export type ApiError = { ok: false; error: string; code: 'auth' | 'not_found' | 'refused' | 'rate' | 'bad_request' | 'update_app' | 'offline' };
export type Answer<T> = { ok: true; data: T } | ApiError;

export interface Me { id: string; name: string | null; email: string; phone: string | null; owner: boolean; terms_notice: { id: number; title: string; summary: string; url: string } | null;
  data_checks: Array<{ code: string; level: 'block' | 'warn'; title: string; body: string; url?: string }> }
export interface Place { slug: string; title: string; location_label?: string; price_cents?: number; images?: string[] }
export interface StayRow { number: string; status: string; check_in: string; check_out: string; guests: number; total_cents: number; listing: string; slug: string; image: string | null }
export interface Charge { number: string; kind_label: string; reason: string; amount_cents: number | null; status: string; answer_by: string | null; answered_at: string | null; evidence: Array<{ id: string; label: string; kind: string }> }
export interface Stay extends StayRow { checkin: { address: string | null; access_code: string | null; access_notes: string | null; check_in_time: string; check_out_time: string } | null;
  ops: { charges: Charge[]; tip: { open: boolean; paid_cents: number | null } | null } | null }
export interface Update { id: number; title: string; body: string; url: string | null; at: string; read: boolean }
export interface Meta { version: number; min_build: number; site: string; help: string; privacy: string; terms: string; delete_account: string }

/** The widget's and the card's answer (src/server/mobile/glance.ts). */
export interface GlanceRead { view: GlanceView; showing: string | null; seen: string[] }

type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<{ status: number; json: () => Promise<unknown> }>;

export function createApi(base: string, build: number, getToken: () => Promise<string | null>, f: Fetch = fetch as unknown as Fetch) {
  async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<Answer<T>> {
    const token = await getToken();
    const headers: Record<string, string> = { accept: 'application/json', 'x-boook-build': String(build) };
    if (token) headers.authorization = `Bearer ${token}`;
    if (body !== undefined) headers['content-type'] = 'application/json';
    try {
      const r = await f(`${base}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
      const j = (await r.json().catch(() => null)) as Answer<T> | null;
      if (j && typeof j === 'object' && 'ok' in j) return j;
      return { ok: false, code: 'refused', error: 'Something went wrong. Try again.' };
    } catch {
      return { ok: false, code: 'offline', error: 'No connection. Check your signal and try again.' };
    }
  }
  const seg = (s: string) => encodeURIComponent(s);
  return {
    meta: () => call<Meta>('GET', '/meta'),
    start: (email: string) => call<{ sent: boolean }>('POST', '/auth/start', { email }),
    link: (link: string) => call<{ token: string; expires_in_days: number }>('POST', '/auth/link', { link }),
    signOut: () => call<Record<string, never>>('POST', '/auth/sign-out', {}),
    me: () => call<Me>('GET', '/me'),
    places: () => call<Place[]>('GET', '/places'),
    place: (slug: string) => call<Place & Record<string, unknown>>('GET', `/places/${seg(slug)}`),
    stays: () => call<StayRow[]>('GET', '/stays'),
    stay: (number: string) => call<Stay>('GET', `/stays/${seg(number)}`),
    updates: () => call<Update[]>('GET', '/updates'),
    notifications: () => call<{ types: Array<{ code: string; label: string; locked: boolean; email: boolean; push: boolean; text: boolean }>; frequency: string; quiet_on: boolean; quiet_from: string; quiet_until: string }>('GET', '/notifications'),
    saveNotifications: (b: { types: Record<string, { email: boolean; push: boolean; text: boolean }>; frequency: string; quiet_on: boolean; quiet_from: string; quiet_until: string }) => call<Record<string, never>>('POST', '/notifications', b),
    termsAck: (id: number) => call<Record<string, never>>('POST', '/terms/ack', { id }),
    answerCharge: (charge: string, agree: boolean, answer: string) => call<Record<string, never>>('POST', '/charges/answer', { charge, agree, answer }),
    pushRegister: (token: string, platform: 'ios' | 'android', device?: string) => call<Record<string, never>>('POST', '/push', { token, platform, device }),
    glance: (p: object) => call<GlanceRead>('POST', '/glance', p),
    glanceCard: (c: object) => call<{ ok: boolean }>('POST', '/glance/card', c),
    glanceForget: (token: string) => call<Record<string, never>>('POST', '/glance/forget', { token }),
    pushRemove: (token: string | null) => call<Record<string, never>>('POST', '/push/remove', { token })
  };
}
export type Api = ReturnType<typeof createApi>;

/** Money in cents as the site shows it. */
export const money = (cents: number | null | undefined) => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format((cents || 0) / 100);
