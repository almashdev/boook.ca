import 'server-only';
import { addressKey, verifyTurnstile } from '@almash/kit/security';
import { normalisePhone, pageField } from '@almash/kit/track';
import { rpc } from '@/lib/db/repo';
import { rateAddress } from '@/lib/identity';
import { foldEmail } from '@/features/mobile/contract';
import { dollars } from '@/lib/money';
import { env, isProduction } from './env';
import { giftOrderPut } from './invoices';
import { queueMail } from './mail';
import { supplyForm } from './supply';

// One entry for every public form. The database validates, rate limits and writes (app.capture); this side checks the
// bot challenge, normalises the phone number and queues the branded emails.
export const FORMS = ['stay_request', 'contact', 'game_claim', 'owner_application', 'partner_application', 'supply_request', 'supply_claim', 'supply_join', 'gift_order'] as const;
export type Form = (typeof FORMS)[number];
export interface CaptureInput { form: Form; name?: string; email?: string; phone?: string; message?: string; role?: string; market?: string; listing?: string;
  check_in?: string; check_out?: string; guests?: number; /** the kind we picked the listing for (0258) */ pick?: string; purpose?: string; how?: 'instant' | 'request'; consent_marketing?: boolean; path?: string; detail?: Record<string, unknown>; turnstile?: string; ref?: string; origin?: Record<string, string> }
interface Captured { lead_id: string; booking_id: string | null; number: string | null; token: string | null; estimate_cents: number | null; listing_title: string | null; is_sample: boolean;
  conflicts: Array<{ kind: string; label: string; from: string; to: string }>; code: string | null; prize: string | null; code_expires_at: string | null; check_in_time?: string | null; check_out_time?: string | null; offer_token: string | null; by_email: boolean | null; /** an owner or a partner picks a time for a call with it, while booked calls are on (0283) */ call_token: string | null; notify: Array<{ email: string; name: string }> }
export class FormProblem extends Error {}

const str = (v: unknown, n: number): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : undefined);
export function cleanInput(raw: unknown): CaptureInput {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const form = FORMS.includes(b.form as Form) ? (b.form as Form) : 'contact';
  const guests = Number(b.guests);
  const origin = b.origin && typeof b.origin === 'object' && !Array.isArray(b.origin) ? Object.fromEntries(Object.entries(b.origin as Record<string, unknown>).filter(([k, v]) => /^[a-z_]{1,20}$/.test(k) && typeof v === 'string').slice(0, 10).map(([k, v]) => [k, k === 'landing' || k === 'referrer' ? pageField(v, 120)! : String(v).slice(0, 120)])) : {};
  const detail = b.detail && typeof b.detail === 'object' && !Array.isArray(b.detail) ? Object.fromEntries(Object.entries(b.detail as Record<string, unknown>).filter(([k, v]) => /^[a-z_]{1,30}$/.test(k) && typeof v === 'string' && v.length <= 200).slice(0, 10)) : {};
  return { form, name: str(b.name, 120), email: b.email === undefined || b.email === '' ? undefined : foldEmail(b.email) || str(b.email, 254), phone: str(b.phone, 40), message: str(b.message, 4000), role: str(b.role, 30), market: str(b.market, 120),
    listing: str(b.listing, 100), check_in: str(b.check_in, 10), check_out: str(b.check_out, 10), guests: Number.isInteger(guests) && guests > 0 ? guests : undefined,
    pick: str(b.pick, 20), purpose: str(b.purpose, 200), how: b.how === 'request' ? 'request' : b.how === 'instant' ? 'instant' : undefined, consent_marketing: b.consent_marketing === true, path: pageField(b.path, 500), detail, origin, turnstile: str(b.turnstile, 2048) };
}

/** `via.app`: the native app's server path (src/server/mobile/flows.ts) has no web page to show the bot check on, so it skips only that check; its caller adds its own address limit. The site never sets it. `ownPage`: the browser sent the form from a page of this site; until the bot check has its keys, the live site takes a form only then. */
export async function capture(input: CaptureInput, who: { ip: string | null; visitor: string | null; ownPage?: boolean }, via?: { app: true }) {
  const human = via?.app ? true : await verifyTurnstile({ secret: env('TURNSTILE_SECRET'), token: input.turnstile, ip: who.ip, allowMissingSecret: !isProduction() || who.ownPage === true });
  if (!human) throw new FormProblem('We could not confirm you are a person. Reload the page and try again.');
  let phone: string | null = null;
  if (input.phone) { phone = normalisePhone(input.phone); if (!phone) throw new FormProblem('That phone number does not look right. Please check it.'); }
  const { turnstile: _t, ...fields } = input; void _t;
  const rateKey = (await addressKey(rateAddress(who.ip, isProduction()), env('VISITOR_SALT') ?? 'local')) ?? null;
  // requests to local businesses, claims and new listing accounts have their own functions (mig 0120)
  if (input.form === 'supply_request' || input.form === 'supply_claim' || input.form === 'supply_join') return supplyForm({ ...fields, form: input.form, phone }, rateKey);
  // a gift card is an order to pay, not a lead (mig 0280)
  if (input.form === 'gift_order') return { ok: true as const, go: `/invoice/${await giftOrderPut({ ...input.detail, name: input.name, email: input.email, message: input.message }, rateKey)}` };
  const r = await rpc<Captured>('capture', { p: { ...fields, phone }, p_visitor: who.visitor, p_rate_key: rateKey });

  // a test address or one of our own team on the live site: kept, marked as a test, and nobody is called about it
  const test = isProduction() && !r.booking_id && (await rpc<boolean>('lead_not_real', { p_lead: r.lead_id }).catch(() => false));
  // emails: a failure to queue never loses the request (it is already stored)
  if (!test) try {
    if (r.booking_id && r.number && r.token && input.email) {
      await queueMail(input.email, 'stay_request_received', { name: input.name, number: r.number, listing: r.listing_title ?? '', checkIn: input.check_in!, checkOut: input.check_out!, guests: input.guests ?? 1,
        estimate: r.estimate_cents ? dollars(r.estimate_cents) : null, token: r.token, inTime: r.check_in_time, outTime: r.check_out_time });
      // instant book: the offer is already there, so the guest gets it with the link to sign and pay
      if (r.offer_token) {
        const o = await rpc<{ total_cents: number; deposit_cents: number; expires_at: string; quote: { lines: Array<{ label: string; amount_cents: number }> } } | null>('offer_view', { p_token: r.offer_token });
        if (o) await queueMail(input.email, 'stay_offer_sent', { name: input.name, number: r.number, listing: r.listing_title ?? '', checkIn: input.check_in!, checkOut: input.check_out!, guests: input.guests ?? 1, total: dollars(o.total_cents, true),
          inTime: r.check_in_time, outTime: r.check_out_time, url: `/offer/${r.offer_token}`, expires: o.expires_at, deposit: o.deposit_cents ? dollars(o.deposit_cents, true) : null, lines: o.quote.lines.map((l) => [l.label, `${l.amount_cents < 0 ? '-' : ''}${dollars(Math.abs(l.amount_cents), true)}`] as [string, string]) }, `offer:${r.offer_token}`);
      }
      for (const s of r.notify) {
        await queueMail(s.email, 'staff_stay_request_new', { number: r.number, listing: r.listing_title, checkIn: input.check_in, checkOut: input.check_out, guests: input.guests ?? 1, url: `/staff/requests/${r.booking_id}` });
        if (r.conflicts.length) await queueMail(s.email, 'staff_calendar_conflict', { number: r.number, listing: r.listing_title, url: `/staff/requests/${r.booking_id}`, clashes: r.conflicts.map((c) => `${c.label}, ${c.from} to ${c.to}`) });
      }
    } else if (input.email) {
      if (input.form === 'game_claim' && r.code && r.prize && r.code_expires_at) await queueMail(input.email, 'prize_code', { name: input.name, prize: r.prize, code: r.code, expires: r.code_expires_at });
      else if (input.form === 'owner_application') await queueMail(input.email, 'owner_application_received', { name: input.name, callUrl: r.call_token ? `/call/${r.call_token}` : null });
      else if (input.form === 'partner_application') await queueMail(input.email, 'partner_application_received', { name: input.name, callUrl: r.call_token ? `/call/${r.call_token}` : null });
      else await queueMail(input.email, 'enquiry_received', { name: input.name, about: r.is_sample ? 'a place like the sample you picked' : null });
      for (const s of r.notify) await queueMail(s.email, 'staff_enquiry_new', { source: input.form.replace(/_/g, ' '), url: `/staff/leads/${r.lead_id}` });
    }
  } catch { console.error('capture: mail could not be queued'); }
  // the address is known under another name (mig 0182): the links go to that inbox only, never to this screen
  const byEmail = r.by_email === true;
  return { ok: true as const, number: r.number, token: byEmail ? null : r.token, by_email: byEmail, is_sample: r.is_sample, code: r.code, prize: r.prize, estimate_cents: r.estimate_cents, offer_token: byEmail ? null : r.offer_token ?? null, call_token: byEmail ? null : r.call_token ?? null };
}
