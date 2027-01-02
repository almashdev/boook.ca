// The flows slice of the BOOOK API (server: src/server/mobile/flows.ts, routes: src/features/mobile/routes/flows.ts).
// Pure TypeScript on the kit's client, so it runs under node --test.
import { hrefOf, type BrowseState, type Choice, type Filter } from '@almash/kit/browse';
import type { PlanPart } from '../../../src/lib/pay-plan.ts';
import type { CallView } from '../../../src/lib/call-times.ts';
import type { Play } from '../../../src/features/games/types.ts';
import type { Poll } from '@almash/kit/chat/visitor-state';
import { query, seg, type Answer } from '@almash/kit/native-app/api-core';

type Client = { get: <T>(path: string) => Promise<Answer<T>>; post: <T>(path: string, body?: unknown) => Promise<Answer<T>> };

export type PriceUnit = 'night' | 'day' | 'evening' | 'person' | 'half-day' | 'hour';
export interface SiteFacts { /** gift cards are for sale */ gift_cards?: boolean; /** the site's chat is open */ chat?: boolean; contact_email: string; phone: string | null; /** the shared number is on WhatsApp */ whatsapp?: boolean; reply_promise: string | null; fee_tiers: Array<{ from: number; to: number | null; pct: number }>; categories: Array<{ id: string; label: string }>; brand: string; phone_box: { photos: boolean; free: number; skip: boolean };
  /** Null while the prize games are off. */ game?: { kinds: string[]; after_seconds: number; code_days: number } | null }
export interface Card { slug: string; category: string; title: string; location: string; market: string; description: string; price_cents: number; price_unit: PriceUnit; max_guests: number; images: string[]; available: boolean; is_sample: boolean; bedrooms: number | null; beds: number | null; baths: number | null; amenities: string[]; min_nights?: number }
/** A card of the list. With `url` it opens there: a car on CarmaCars.ca, or a local business's own page. */
export interface ListCard extends Omit<Card, 'price_cents'> { price_cents: number | null; url?: string; cta?: string; kind?: string; credit?: string; example?: string }
export interface DateRange { from: string; to: string }
/** The one list: a page of cards, and the filters with their counts as the site shows them. */
export interface BookList { cards: ListCard[]; near: ListCard[]; total: number; page: number; pages: number; taken: number; filters: Filter[]; state: BrowseState; sorts: Choice[]; noun: [string, string] }
export interface Review { rating: number; body: string | null; author: string; stayed_on: string | null; source: string; reply: string | null; at: string }
export interface Listing extends Card {
  search_copy: string | null; city: string | null; property_type: string | null; property_type_label: string | null; cleaning_fee_cents?: number | null; cancel?: string; similar?: Card[];
  house_rules: string | null; check_in_time: string | null; check_out_time: string | null; monthly_price_cents: number | null; taken?: Array<[string, string]>; instant_book?: boolean;
  reviews: { count: number; average: number | null; items: Review[] } | null; place_links: Array<{ path: string; title: string }>; /** who the visitor rents from, and the first steps of a booking: label and words */ host: Array<[string, string]>; steps: Array<[string, string]>; reply_promise: string | null; contact_email: string; phone: string | null; whatsapp?: boolean; add_ons: boolean }
export interface Quote { nudge?: { text: string; button: string; addNights: number } | null; lines: Array<{ code: string; label: string; amount_cents: number }>; total_cents: number; deposit_cents: number; instant_book: boolean; free: boolean; check_in_time?: string; check_out_time?: string; /** when nights are taken: the next available dates of the same length */ open?: DateRange[] }
export interface Sent { ok: true; number: string | null; token: string | null; is_sample: boolean; offer_token: string | null; by_email?: boolean; /** an owner or a partner may pick a time for a call */ call_token?: string | null; estimate_cents: number | null; /** a prize claim's code */ code?: string | null }
export type RequestView = { number: string; status: string; check_in: string; check_out: string; guests: number; estimate_cents: number; staff_reply: string | null; offer_token: string | null;
  listing: { title: string; slug: string; location: string }; /** the first day has gone by and nothing was paid */ past?: boolean; reply_promise: string | null; contact_email: string };
export type CallBooking = CallView & { ics_url: string };
export interface Offer { offer_token: string; status: string; expired: boolean; expires_at: string; expires_label: string; quote: { nights: number; lines: Array<{ code: string; label: string; amount_cents: number }>; total_cents: number }; total_cents: number; deposit_cents: number;
  message: string | null; number: string; check_in: string; check_out: string; in_time?: string; out_time?: string; guests: number; guest_name: string | null; signed: boolean; due_cents: number; paid: boolean; agreement: string; listing: { title: string; location: string; slug: string };
  etransfer: { steps: string[] | null; help: string } | null; ics_url: string; next_token?: string | null; shut?: string | null; can_ask_again?: boolean; asked_again?: boolean; credit_cents?: number;
  /** paid in parts (0279), and what is asked now */ plan?: PlanPart[] | null; pay_now_cents?: number; pay_due_cents?: number; etransfer_said_at?: string | null; gift_cards?: boolean }
export type PayStep = { kind: 'paid' } | { kind: 'etransfer' } | { kind: 'card'; payment_id: string } | { kind: 'test'; payment_id: string };
export interface CardPay { amount_cents: number; currency: string; kind: 'stay' | 'tip' | 'hold' | 'claim'; done: boolean; sheet: { env: 'prod' | 'demo'; intent: string; secret: string; currency: string; customer: string | null; save: boolean; mode: 'auto' | 'manual' | 'preauth' } | null; offer: string | null; back: string | null }
export interface Rewards { on: boolean; ladder: Array<{ name: string; min_points: number; perks: string[]; occasion_pct: number }>; ways: Array<{ label: string; points: number }>;
  rules: { points_per_dollar: number; cents_per_100: number; min_redeem: number; code_days: number; expire_months: number; black_credit_cents: number } }
export interface Role { id: string; title: string; summary: string; type: string | null; location: string | null; applyUrl: string }
export interface OwnerAgreement { owner_name?: string | null; token: string; title: string; status: string; document: string; sha256: string; fee_pct: number; listing: string | null; signer_name: string | null; signed_at: string | null; reviewed: boolean; drawn_png: string | null }
export type Stroke = Array<[number, number]>;
export type Signing = { name: string; agree: boolean; strokes: Stroke[] };
export type FormId = 'stay_request' | 'contact' | 'game_claim' | 'owner_application' | 'partner_application' | 'supply_request' | 'supply_claim' | 'supply_join' | 'gift_order';

/** `sendForm` posts a public form with the app's attestation over the exact body (screens/Flows/flowsApi.ts); without it the plain client posts. */
export function createFlowsApi(c: Client, sendForm?: (path: string, body: unknown) => Promise<Answer<unknown>>) {
  return {
    site: () => c.get<SiteFacts>('/flows/site'),
    book: (s: BrowseState) => c.get<BookList>(hrefOf('/book', s)),
    listing: (slug: string) => c.get<Listing>(`/book/${seg(slug)}`),
    quote: (slug: string, checkIn: string, checkOut: string, guests: number) => c.get<Quote>(`/book/${seg(slug)}/quote${query({ check_in: checkIn, check_out: checkOut, guests })}`),
    dateWatch: (listing: string, checkIn: string, checkOut: string, email: string) => c.post<unknown>('/date-watch', { listing, check_in: checkIn, check_out: checkOut, email }),
    savedCards: (slugs: string[]) => c.get<{ cards: Card[] }>(`/saved${query({ s: slugs.join(',') })}`),
    saveOnAccount: (b: { add?: string[]; remove?: string[] }) => c.post<{ slugs: string[] }>('/saved', b),
    send: (form: FormId, body: Record<string, unknown>): Promise<Answer<Sent>> => (sendForm ?? c.post)(`/forms/${form}`, body) as Promise<Answer<Sent>>,
    play: (game: string) => c.post<Play>('/game', { game }),
    /** the site's chat, one request of the kit's talk */
    chat: (b: Record<string, unknown>) => c.post<Poll>('/chat', b),
    lead: (b: Record<string, unknown>) => c.post<Record<string, never>>('/leads', b),
    request: (token: string) => c.get<RequestView>(`/requests/${seg(token)}`),
    call: (token: string) => c.get<CallBooking>(`/calls/${seg(token)}`),
    bookCall: (token: string, slot: string, phone: string) => c.post<CallBooking>(`/calls/${seg(token)}/book`, { slot, phone }),
    cancelCall: (token: string) => c.post<CallBooking>(`/calls/${seg(token)}/cancel`, {}),
    offer: (token: string, pay?: 'etransfer') => c.get<Offer>(`/offers/${seg(token)}${query({ pay })}`),
    sign: (token: string, s: Signing) => c.post<{ signed: true; pay: PayStep }>(`/offers/${seg(token)}/sign`, s),
    pay: (token: string) => c.post<{ pay: PayStep }>(`/offers/${seg(token)}/pay`, {}),
    etransferSaid: (token: string) => c.post<Record<string, never>>(`/offers/${seg(token)}/etransfer-said`, {}),
    useGift: (token: string, code: string) => c.post<{ said: string }>(`/offers/${seg(token)}/gift`, { code }),
    invoiceSaid: (token: string) => c.post<Record<string, never>>(`/invoices/${seg(token)}/said`, {}),
    askAgain: (token: string) => c.post<{ open: boolean }>(`/offers/${seg(token)}/ask-again`, {}),
    cardPay: (id: string, where: { offer?: string | null; back?: string | null; claim?: string | null; hold?: string | null }) => c.get<CardPay>(`/pay/card/${seg(id)}${query({ offer: where.offer, back: where.back, claim: where.claim, hold: where.hold })}`),
    settle: (id: string) => c.post<Record<string, never>>(`/pay/card/${seg(id)}`, {}),
    testPage: (id: string, where: { offer?: string | null; back?: string | null }) => c.get<{ offer: string | null; back: string | null }>(`/pay/test/${seg(id)}${query({ offer: where.offer, back: where.back })}`),
    testPay: (id: string, where: { offer?: string | null; back?: string | null }, outcome: 'paid' | 'fail') => c.post<{ paid: boolean }>(`/pay/test/${seg(id)}`, { ...where, outcome }),
    /** What the button of an emailed stop link does: date alerts have a key only, offers an address and its key. */
    stopDates: (t: string) => c.post<Record<string, never>>('/unsubscribe', { t }),
    unsubscribe: (e: string, t: string) => c.post<Record<string, never>>('/unsubscribe', { e, t }),
    careers: () => c.get<{ roles: Role[]; live: boolean; central: string }>('/careers'),
    rewards: () => c.get<Rewards | null>('/rewards'),
    agreement: (token: string) => c.get<OwnerAgreement>(`/agreements/${seg(token)}`),
    signAgreement: (token: string, s: Signing & { sha256: string }) => c.post<{ signed: true }>(`/agreements/${seg(token)}/sign`, s)
  };
}
export type FlowsApi = ReturnType<typeof createFlowsApi>;
