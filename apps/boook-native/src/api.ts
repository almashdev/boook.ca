// The BOOOK API client (server contract: src/features/mobile/contract.ts in the site). Pure TypeScript: no React Native
// import, so it runs under node --test. The token is passed in; storage is session.ts's job.

import type { GlanceView } from '@almash/kit/glance';
import { createClient, seg, type Answer, type ApiError } from '@almash/kit/native-app/api-core';

export const API_VERSION = 1;
export type { Answer, ApiError };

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

export function createApi(base: string, build: number, getToken: () => Promise<string | null>, f?: Fetch) {
  const c = createClient(base, build, 'x-boook-build', getToken, f as never);
  return {
    meta: () => c.get<Meta>('/meta'),
    start: (email: string) => c.post<{ sent: boolean }>('/auth/start', { email }),
    link: (link: string, phone: { device: string; platform: string } | null = null) => c.post<{ token: string; expires_in_days: number }>('/auth/link', { link, ...phone }),
    signOut: () => c.post<Record<string, never>>('/auth/sign-out', {}),
    me: () => c.get<Me>('/me'),
    places: () => c.get<Place[]>('/places'),
    place: (slug: string) => c.get<Place & Record<string, unknown>>(`/places/${seg(slug)}`),
    stays: () => c.get<StayRow[]>('/stays'),
    stay: (number: string) => c.get<Stay>(`/stays/${seg(number)}`),
    updates: () => c.get<Update[]>('/updates'),
    notifications: () => c.get<{ types: Array<{ code: string; label: string; locked: boolean; email: boolean; push: boolean; text: boolean }>; frequency: string; quiet_on: boolean; quiet_from: string; quiet_until: string }>('/notifications'),
    saveNotifications: (b: { types: Record<string, { email: boolean; push: boolean; text: boolean }>; frequency: string; quiet_on: boolean; quiet_from: string; quiet_until: string }) => c.post<Record<string, never>>('/notifications', b),
    termsAck: (id: number) => c.post<Record<string, never>>('/terms/ack', { id }),
    answerCharge: (charge: string, agree: boolean, answer: string) => c.post<Record<string, never>>('/charges/answer', { charge, agree, answer }),
    pushRegister: (token: string, platform: 'ios' | 'android', device?: string) => c.post<Record<string, never>>('/push', { token, platform, device }),
    glance: (p: object) => c.post<GlanceRead>('/glance', p),
    glanceCard: (card: object) => c.post<{ ok: boolean }>('/glance/card', card),
    glanceForget: (token: string) => c.post<Record<string, never>>('/glance/forget', { token }),
    pushRemove: (token: string | null) => c.post<Record<string, never>>('/push/remove', { token })
  };
}
export type Api = ReturnType<typeof createApi>;

/** Money in cents as the site shows it. */
export const money = (cents: number | null | undefined) => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format((cents || 0) / 100);
