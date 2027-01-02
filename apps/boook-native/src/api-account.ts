import type { PlanPart } from '../../../src/lib/pay-plan.ts';
import type { OwnerFiles } from '../../../src/lib/owner-files.ts';
import type { EmailChange } from '../../../src/lib/email-change.ts';
import { createClient, seg, type Answer } from '@almash/kit/native-app/api-core';

// Typed calls for the account slice: the guest account, one stay, the owner portal, the investor portal and the partner
// page. The server side is src/server/mobile/account.ts. Pure TypeScript (no React Native import) so node --test runs it.
type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body?: string | FormData }) => Promise<{ status: number; json: () => Promise<unknown> }>;
export type Ok = Record<string, never>;

// ---- guest
export interface Tier { code: string; name: string; min_points: number; perks: string[]; occasion_pct: number }
export interface Rewards { on: boolean; balance: number; points_12m: number; tier: Tier; next: { name: string; needs: number } | null; ladder: Tier[]; ways: Array<{ label: string; points: number }>;
  rules: { points_per_dollar: number; cents_per_100: number; min_redeem: number; code_days: number; expire_months: number }; birthday: string | null;
  codes: Array<{ code: string; value_cents: number; kind: string; status: string; expires_at: string }>; history: Array<{ kind: string; points: number; label: string; at: string }> }
export interface Evidence { id: string; kind: string; label: string; key: string | null; content_type: string | null; source: string }
export interface StayCharge { id: string; number: string; kind_label: string; help: string; amount_cents: number | null; reason: string; status: string; created_at: string; answer_by: string | null; answered_at: string | null; decided_at: string | null; collected_cents: number; evidence: Evidence[] }
export interface StayFull { number: string; status: string; check_in: string; check_out: string; in_time?: string; out_time?: string; guests: number; token: string; total_cents: number; paid_cents: number; signed_at: string | null; staff_reply: string | null;
  secondary_contact: { name: string; phone: string | null } | null; listing: { title: string; location: string; slug: string; house_rules: string | null; check_in_time: string; check_out_time: string };
  offer: { token: string; status: string; quote: { lines: Array<{ code: string; label: string; amount_cents: number }> }; total_cents: number; deposit_cents: number } | null;
  agreement: { signed_at: string; signer_name: string; document: string; drawn_png?: string | null } | null; payments: Array<{ kind: string; method: string; amount_cents: number; status: string; at: string }>; deposit_invoices?: Array<{ number: string; token: string | null; cents: number; taken: boolean }>;
  cancel: { days_before: number; refund_pct: number; refund_cents: number; paid_cents: number; credit_cents?: number }; cancel_asked: boolean;
  checkin: { address: string | null; access_code: string | null; access_notes: string | null; check_in_time: string; check_out_time: string } | null; checkin_opens_at: string;
  ops: { id_required: boolean; id_status: string | null; id_reason: string | null; id_back_only?: boolean; hold?: { state: 'done' | 'soon' | 'later' | 'needed'; amount_cents: number; refused: boolean; same_card: boolean } | null; charges: StayCharge[]; checkin_photos: number; can_add_checkin: boolean;
    tip: { open: boolean; paid_cents: number | null; choices: number[]; base_cents: number; cleaner: string | null } | null } | null }
export interface StayMore { self_check: boolean; can_arrive: boolean; can_leave: boolean; can_report: boolean; can_review: boolean; google_review_url: string | null;
  issues: Array<{ id: string; label: string; urgent: boolean; status: string; body: string; reply: string | null; at: string }>;
  claims: Array<{ id: string; amount_cents: number; reason: string; status: string; sent_at: string; reply: string | null; paid_cents: number | null }>;
  review: { rating: number; body: string | null; reply: string | null; status: string } | null;
  chat: { id: string; status: string; messages: Array<{ author: string; body: string; at: string; by: string | null }> } | null }
export interface StayAsk { id: string; kind: 'extend' | 'early_check_in' | 'late_check_out'; what: string; status: string; lines: Array<{ code: string; label: string; amount_cents: number }> | null; amount_cents: number; staff_note: string | null; /** the yes ends then, in words */ until?: string | null; /** nights that come off when they are not paid: the rule, or the moment */ unpaid?: string | null; /** paid with the last part of the stay */ last_part?: boolean }
export interface ExtendQuote { nights: number; lines: Array<{ code: string; label: string; amount_cents: number }>; total_cents: number; check_out: string }
/** What the server worked out for the stay: the steps, the one next thing, what to have ready and what may be asked. */
export interface OwedRow { key: string; title: string; note?: string; cents: number; dueOn?: string | null; overdue?: boolean; how?: string | null }
export interface StayMoreView { owed?: OwedRow[]; more: StayMore | null; checkin: CheckinVisits | null; steps: Array<{ key: string; label: string; state: 'done' | 'now' | 'later' }>; next: { title: string; body: string; go: string | null; button: string | null } | null;
  ready: Array<{ label: string; done: boolean; need: boolean }>;
  plan: { /** paid in parts */ plan?: PlanPart[] | null; balance_cents: number; credit_cents?: number; offer_token: string | null; ended_token?: string | null; guide: boolean; can_ask: boolean; can_ask_early: boolean; max_out: string; asks: StayAsk[]; early: Array<[string, string]>; late: Array<[string, string]> } | null }
export interface HouseGuideFields { wifi_name: string | null; wifi_password: string | null; parking: string | null; heating: string | null; garbage: string | null; appliances: string | null; shutoffs: string | null; nearby: string | null }
export interface GuestGuide { listing: string; guide: HouseGuideFields | null }
export interface CheckinVisits { settings: { enabled: boolean; interval_days: number }; visits: Array<{ id: string; seq: number; status: string; due_on: string; slot_at: string | null; done_at: string | null }>;
  next: { id: string; seq: number; status: string; due_on: string; slot_at: string | null; slots: string[] } | null }
export interface Notice { id: number; title: string; body: string; url: string | null; urgent: boolean; at: string; read: boolean }
export interface File64 { name?: string; content_type?: string; b64: string }

// ---- owner
export interface OwnerStayRow { number: string; listing_id: string; listing: string; check_in: string; check_out: string; nights: number; guests: number; guest: string; own: boolean; status: string;
  split: { base_cents: number; fee_pct: number; fee_cents: number; owner_cents: number; damage_cents: number } }
export interface OwnerHome { id: string; name: string | null; email: string; phone: string | null; company: string | null; status: string; fee_pct: number; /** none on a page kept from before */ fee_words?: string;
  properties: Array<{ id: string; title: string; status: string; review: string; review_note: string | null; slug: string; location: string; cover: string | null; blockers: string[] }>;
  /** null, like `todo`, on a page kept on the phone */ upcoming: OwnerStayRow[] | null; month_cents: number; coming_cents: number; paid_year_cents: number; to_sign: Array<{ token: string; title: string; listing: string | null; sent_at: string }>; unread: number; payouts_ready: boolean; todo: OwnerTodo[] | null }
export interface OwnerTodo { key: string; title: string; body: string; button: string; url: string; first: boolean }
export interface PerfRates { available: number; booked: number; revenue_cents: number; occupancy: number | null; nightly_cents: number | null; per_available_cents: number | null }
export interface OwnerPerformance { since: string | null; months: unknown[]; properties: Array<{ id: string; title: string }>; total: PerfRates; ahead: PerfRates; rows: Array<{ month: string; now: { revenue_cents: number } | null; before: { revenue_cents: number } | null }> }
export interface OwnerMonth { month: string; today: string; spans: Array<{ from: string; to: string; kind: 'stay' | 'own' | 'block'; label: string; nights?: number }> }
export interface OwnerPayouts { payouts: Array<{ amount_cents: number; status: string; eligible_at: string; sent_at: string | null; manual: boolean; statement: string | null }>; bank: { holder: string; last4: string; verified: boolean } | null }
export interface AddressHit { label: string; city_id: string | null }
export interface OwnerDoc { token: string; title: string; status: string; listing: string | null; sent_at: string; signed_at: string | null }
export interface StatementRow { id: string; period: string; net_cents: number; stays: number; sent_at: string; payout: string | null }
export interface Statement { id: string; owner: string; company: string | null; period: string; status: string;
  lines: Array<{ number: string; listing: string; check_in: string; check_out: string; nights: number; status: string; base_cents: number; fee_pct: number; fee_cents: number; damage_cents: number; owner_cents: number }>;
  expenses: Array<{ spent_on: string; listing: string; category: string; note: string; amount_cents: number }>; stays_cents: number; fee_cents: number; damage_cents: number; expense_cents: number; carried_cents: number; net_cents: number;
  /** flat amounts of the month, part of fee_cents; an answer kept from before has none */ monthly?: Array<{ listing_id: string; listing: string; amount_cents: number }>; /** stays that wait for the guest's last part */ waiting?: string[]; first_period: boolean; first_signed: string | null; note: string | null; sent_at: string | null;
  payout: { status: string; amount_cents: number; sent_at: string | null; eligible_at: string; manual: boolean } | null }
export interface Property { id: string; title: string; status: string; review: string; review_note: string | null; slug: string; address: string; description: string | null; bedrooms: number | null; beds: number | null; baths: number | null;
  max_guests: number; amenities: string[] | null; house_rules: string | null; price_cents: number; owner_min_cents: number | null; owner_max_cents: number | null; blockers: string[]; min_photos: number;
  photos: Array<{ id: string; cover: boolean; edit?: string | null }>; calendar: Array<{ from: string; to: string; what: string; id: string | null; mine: boolean }>; offline: Array<{ from: string; to: string | null; status: string; note: string | null }>;
  cover_auto?: boolean; agreement: { status: string; token: string; fee_pct: number; fee_words?: string; signed_at: string | null } | null }
export interface PropertyView { property: Property; steps: { stage?: string; [k: string]: unknown } | null; referrals: { scans: number; scans30: number; clicks: Record<string, number> } | null }
export interface PropertyForm { title: string; description: string; bedrooms: string; beds: string; baths: string; max_guests: string; amenities: string; house_rules: string; price: string; owner_min: string; owner_max: string }

// ---- partner and investor
/** An owner the partner handed in, with how far it is. */
export type HandedIn = import('../../../src/features/site/hand-in-words.ts').HandedIn;
export interface PartnerPortalData { id: string; name: string; code: string; status: string; guest_pct: number; owner_bounty_cents: number;
  agreement: { status: string; document: string; sha256: string; signed_at: string | null; signer_name: string | null } | null;
  referred: { leads: number; stays: number; owners: number }; commissions: Array<{ kind: string; amount_cents: number; status: string; at: string; paid: string | null }>;
  hand_in?: boolean; handed?: HandedIn[]; payouts_ready: boolean; updates: Array<{ title: string; body: string; at: string }> }
export interface InvestorItem { id: string; title: string; kind: string; version: number; file_kind: 'pdf' | 'link'; updated_at: string; updated_on: string; link_url: string | null; size_bytes?: number | null }
export interface InvestorPortal { me: { id: string; name: string; email: string; unread: number; notices: Array<{ item: string; version: number; title: string; at: string; read: boolean }> };
  library: { kinds: Array<{ key: string; label: string; items: InvestorItem[] }> }; feed: Array<{ id: string; title: string; date: string | null; points: string[] }> }

export function createAccountApi(base: string, build: number, getToken: () => Promise<string | null>, getInvestor: () => Promise<string | null>, f?: Fetch) {
  const g = createClient(base, build, 'x-boook-build', getToken, f as never);
  const inv = createClient(base, build, 'x-boook-build', getInvestor, f as never); // the investor's own Bearer token
  const anon = createClient(base, build, 'x-boook-build', async () => null, f as never);
  async function upload<T>(path: string, form: FormData, key: string): Promise<Answer<T>> {
    const token = await getToken();
    const headers: Record<string, string> = { accept: 'application/json', 'x-boook-build': String(build), 'idempotency-key': key };
    if (token) headers.authorization = `Bearer ${token}`;
    try {
      const r = await (f ?? (fetch as unknown as Fetch))(`${base}${path}`, { method: 'POST', headers, body: form });
      const j = (await r.json().catch(() => null)) as Answer<T> | null;
      return j && typeof j === 'object' && 'ok' in j ? j : { ok: false, code: 'refused', error: 'Something went wrong. Try again.' };
    } catch { return { ok: false, code: 'offline', error: 'No connection. Check your signal and try again.' }; }
  }
  const stay = (n: string) => `/stays/${seg(n)}`;
  const prop = (id: string) => `/owner/properties/${seg(id)}`;
  return {
    // guest account
    fix: (fix: 'name' | 'phone', value: string) => g.post<Ok>('/account/fix', { fix, value }),
    emailChange: () => g.get<EmailChange | { email: null }>('/account/email'),
    changeEmail: (email: string) => g.post<Ok>('/account/email', { email }),
    endOthers: (device: string) => g.post<{ ended: number }>('/account/devices/end', { device }),
    deleteAccount: (confirm: string) => g.post<Ok>('/account/delete', { confirm }),
    exportAccount: () => g.get<Record<string, unknown>>('/account/export'),
    rewards: () => g.get<Rewards>('/account/rewards'),
    redeem: (points: number) => g.post<{ code: string }>('/rewards/redeem', { points }),
    cancelCode: (code: string) => g.post<Ok>('/rewards/cancel', { code }),
    birthday: (birthday: string) => g.post<Ok>('/rewards/birthday', { birthday }),
    owed: () => g.get<OwedRow[]>('/owed'),
    payOwed: (key: string) => g.post<{ url: string }>('/owed/pay', { key }),
    // one stay
    stay: (n: string) => g.get<StayFull>(stay(n)),
    stayMore: (n: string) => g.get<StayMoreView>(`${stay(n)}/more`),
    extendQuote: (n: string, check_out: string) => g.post<ExtendQuote>(`${stay(n)}/extend-quote`, { check_out }),
    ask: (n: string, b: { kind: StayAsk['kind']; check_out?: string; time?: string; note?: string }) => g.post<{ approved?: boolean; amount_cents?: number }>(`${stay(n)}/ask`, b),
    askWithdraw: (n: string, id: string) => g.post<Ok>(`${stay(n)}/ask-withdraw`, { id }),
    askAccept: (n: string, id: string) => g.post<{ offer_token: string; amount_cents: number }>(`${stay(n)}/ask-accept`, { id }),
    houseGuide: (n: string) => g.get<GuestGuide>(`${stay(n)}/house-guide`),
    receipt: (n: string) => g.get<File64>(`${stay(n)}/receipt`),
    agreement: (n: string) => g.get<File64>(`${stay(n)}/agreement`),
    contact: (n: string, name: string, phone: string) => g.post<Ok>(`${stay(n)}/contact`, { name, phone }),
    checkinPick: (n: string, visit: string, at: string) => g.post<Ok>(`${stay(n)}/checkin-pick`, { visit, at }),
    askCancel: (n: string, reason: string) => g.post<Ok>(`${stay(n)}/cancel`, { reason }),
    selfCheck: (n: string, step: 'in' | 'out', note?: string) => g.post<Ok>(`${stay(n)}/self-check`, { step, note }),
    claim: (n: string, id: string, accept: boolean, text?: string) => g.post<Ok>(`${stay(n)}/claim`, { id, accept, text }),
    review: (n: string, r: { rating: number; cleanliness?: number; accuracy?: number; communication?: number; location?: number; body?: string }) => g.post<{ google: string | null }>(`${stay(n)}/review`, r),
    chat: (n: string, body: string) => g.post<Ok>(`${stay(n)}/chat`, { body }),
    /** The words of a report, once for its key; its photos follow by themselves (src/uploads.ts). */
    issue: (n: string, form: FormData, key: string) => upload<{ id: string }>(`${stay(n)}/issue`, form, key),
    deposit: (n: string, how: 'same' | 'other') => g.post<{ url: string | null }>(`${stay(n)}/deposit`, { how }),
    tip: (n: string, t: { pct?: number | null; amount?: string; note?: string }) => g.post<{ url: string }>(`${stay(n)}/tip`, t),
    answerCharge: (charge: string, agree: boolean, answer: string) => g.post<Ok>('/charges/answer', { charge, agree, answer }),
    chargeKit: (charge: string) => g.get<File64>(`/charges/${seg(charge)}/kit`),
    evidence: (id: string) => g.get<File64>(`/evidence/${seg(id)}`),
    updates: () => g.get<Notice[]>('/updates'),
    // owner
    ownerHome: () => g.get<OwnerHome>('/owner'),
    ownerStays: () => g.get<OwnerStayRow[]>('/owner/stays'),
    ownerPayouts: () => g.get<OwnerPayouts>('/owner/payouts'),
    saveBank: (b: { holder: string; institution_no: string; transit_no: string; account_no: string }) => g.post<Ok>('/owner/bank', b),
    payoutSetup: () => g.post<{ url: string }>('/owner/payout-setup', {}),
    payoutCheck: () => g.post<Ok>('/owner/payout-check', {}),
    ownerFiles: () => g.get<OwnerFiles>('/owner/files'),
    ownerFileAdd: (form: FormData, key: string) => upload<{ id: string }>('/owner/files', form, key),
    ownerFile: (id: string) => g.get<File64>(`/owner/files/${seg(id)}`),
    ownerFileRemove: (id: string) => g.post<Ok>(`/owner/files/${seg(id)}/remove`),
    addresses: (q: string) => g.get<AddressHit[]>(`/owner/addresses?q=${encodeURIComponent(q)}`),
    ownerDocuments: () => g.get<OwnerDoc[]>('/owner/documents'),
    statements: () => g.get<StatementRow[]>('/owner/statements'),
    statement: (id: string) => g.get<Statement>(`/owner/statements/${seg(id)}`),
    statementPdf: (id: string) => g.get<File64>(`/owner/statements/${seg(id)}/pdf`),
    ownerYear: (year: string, csv: boolean) => g.get<File64>(`/owner/year/${seg(year)}${csv ? '?as=csv' : ''}`),
    performance: (property: string) => g.get<OwnerPerformance>(`/owner/performance${property ? `?property=${seg(property)}` : ''}`),
    calendar: (id: string, month: string) => g.get<OwnerMonth>(`${prop(id)}/calendar${month ? `?month=${seg(month)}` : ''}`),
    ownerGuide: (id: string) => g.get<{ guide: HouseGuideFields | null }>(`${prop(id)}/house-guide`),
    ownerGuideSave: (id: string, b: HouseGuideFields) => g.post<Ok>(`${prop(id)}/house-guide`, b),
    ownerUpdates: () => g.get<Notice[]>('/owner/updates'),
    ownerRead: () => g.post<Ok>('/owner/updates/read', {}),
    ownerProfile: (b: { name: string; phone: string; company: string }) => g.post<Ok>('/owner/profile', b),
    cities: () => g.get<Array<{ id: string; name: string }>>('/owner/cities'),
    addProperty: (b: { address: string; city_id: string; property_type: string }) => g.post<{ id: string }>('/owner/properties', b),
    property: (id: string) => g.get<PropertyView>(prop(id)),
    saveProperty: (id: string, b: Partial<PropertyForm>) => g.post<Ok>(`${prop(id)}/save`, b),
    submitProperty: (id: string) => g.post<Ok>(`${prop(id)}/submit`, {}),
    photo: (id: string) => g.get<File64>(`/owner/photos/${seg(id)}`),
    photoChange: (id: string, photo_id: string, action: 'cover' | 'best' | 'up' | 'down' | 'remove' | 'undo') => g.post<Ok>(`${prop(id)}/photo-change`, { photo_id, action }),
    photoEdit: (id: string, photo_id: string, op: string) => g.post<Ok>(`${prop(id)}/photo-edit`, { photo_id, op }),
    ownStay: (id: string, b: { check_in: string; check_out: string; guests: number; reason?: string }) => g.post<Ok>(`${prop(id)}/own-stay`, b),
    ownStayCancel: (id: string, stayId: string) => g.post<Ok>(`${prop(id)}/own-stay-cancel`, { id: stayId }),
    offline: (id: string, b: { from: string; to: string; reason: string }) => g.post<Ok>(`${prop(id)}/offline`, b),
    sign: (id: string) => g.get<{ title: string; live: boolean; address: string; rows: string[] }>(`${prop(id)}/sign`),
    // partner (the id and key are the credential)
    partner: (id: string, key: string) => anon.post<PartnerPortalData>('/partner/portal', { id, key }),
    partnerSign: (id: string, key: string, name: string, agree: boolean, sha256: string) => anon.post<Ok>('/partner/sign', { id, key, name, agree, sha256 }),
    partnerLead: (id: string, key: string, b: { name: string; email: string; phone: string; city: string; about: string; agreed: boolean }) => anon.post<Ok>('/partner/lead', { id, key, ...b }),
    partnerSetup: (id: string, key: string) => anon.post<{ url: string }>('/partner/payout-setup', { id, key }),
    partnerCheck: (id: string, key: string) => anon.post<Ok>('/partner/payout-check', { id, key }),
    // investor
    investorStart: (email: string) => anon.post<{ sent: boolean }>('/investor/start', { email }),
    investorLink: (link: string) => anon.post<{ token: string; expires_in_days: number }>('/investor/link', { link }),
    investor: () => inv.get<InvestorPortal>('/investor/portal'),
    investorRead: () => inv.post<Ok>('/investor/read', {}),
    investorDocument: (id: string) => inv.get<{ kind: 'pdf' | 'link'; url: string; title: string }>(`/investor/documents/${seg(id)}`),
    investorSignOut: () => inv.post<Ok>('/investor/sign-out', {})
  };
}
export type AccountApi = ReturnType<typeof createAccountApi>;
