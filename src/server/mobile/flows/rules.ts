// Pure rules of the flows slice (no server or database import, so node --test runs them). The database still decides
// every price, date and signature; these checks only refuse input that could never be right, in the site's own words.
import { strokesToPng, readStrokes } from './signature.ts';

export const FORMS = ['stay_request', 'contact', 'owner_application', 'supply_request', 'supply_claim', 'supply_join'] as const;
export type AppForm = (typeof FORMS)[number];
export const formOk = (v: unknown): v is AppForm => typeof v === 'string' && (FORMS as readonly string[]).includes(v);
export const offerTokenOk = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9]{32,80}$/.test(v);
export const agreementTokenOk = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
export const paymentIdOk = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f-]{36}$/.test(v);
export const slugOk = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9][a-z0-9-]{1,99}$/.test(v);
export const tipBackOk = (v: unknown): v is string => typeof v === 'string' && /^\/account\/stays\/BK-\d{4,9}$/.test(v);
export const dayOk = (v: unknown): v is string => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};

/** Where a started payment goes, from the address the site's startPayment gives back. */
export type PayStep = { kind: 'paid' } | { kind: 'etransfer' } | { kind: 'card'; payment_id: string } | { kind: 'test'; payment_id: string };
export function payStep(url: string): PayStep | null {
  const card = /^\/pay\/card\/([0-9a-f-]{36})(?:[?#]|$)/.exec(url);
  if (card) return { kind: 'card', payment_id: card[1]! };
  const test = /^\/pay\/test\/([0-9a-f-]{36})(?:[?#]|$)/.exec(url);
  if (test) return { kind: 'test', payment_id: test[1]! };
  if (/^\/offer\/[a-f0-9]{32,80}\?pay=etransfer$/.test(url)) return { kind: 'etransfer' };
  if (/^\/offer\/[a-f0-9]{32,80}\?paid=1$/.test(url)) return { kind: 'paid' };
  return null;
}

export type SignRead = { ok: true; name: string; agree: true; drawn: string } | { ok: false; error: string };
/** The name, the tick and the drawn strokes of a signing, turned into what the database takes (a PNG). */
export function readSign(b: Record<string, unknown>): SignRead {
  const name = typeof b.name === 'string' ? b.name.trim().slice(0, 120) : '';
  if (name.length < 2) return { ok: false, error: 'Type your full name.' };
  if (b.agree !== true) return { ok: false, error: 'Tick the box to say you have read and agree.' };
  const drawn = strokesToPng(readStrokes(b.strokes));
  if (!drawn) return { ok: false, error: 'Draw your signature in the box to sign.' };
  return { ok: true, name, agree: true, drawn };
}

/** A body read with a limit of its own (a signature is bigger than the kit's 16 KB). */
export async function bodyUpTo(req: Request, max: number): Promise<Record<string, unknown>> {
  const t = await req.text();
  if (t.length > max) throw new RangeError('too big');
  const v: unknown = t ? JSON.parse(t) : {};
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

/** Only an /manage path of the guide pages, as a list of segments (null: not one). */
export function gridPath(v: unknown): string[] | null {
  if (typeof v !== 'string' || v.length > 200) return null;
  const parts = v.split('/').filter(Boolean);
  if (parts[0] !== 'manage' || parts.length > 6 || !parts.every((p) => /^[a-z0-9][a-z0-9-]{0,80}$/.test(p))) return null;
  return parts.slice(1);
}
