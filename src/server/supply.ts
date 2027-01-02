import 'server-only';
import { amountText } from '@almash/kit/native-app/typing';
import { readFeed, type Facts } from '@almash/kit/supply';
import { rpc } from '@/lib/db/repo';
import { CAR_AGREE, CAR_STATES, type Kind, type PublicKind } from '@/features/supply/words';
import type { ClaimMail } from '@almash/kit/claim';
import { later, sendClaimMail, startClaim } from './claim';
import { env, origin } from './env';
import { removeFiles } from './files';
import { queueMail, unsubscribeUrl } from './mail';
import { torontoToday } from '@/lib/toronto-day';
import { cached } from './page-cache';

// Local businesses and people's own listings (REQ-119, mig 0120): public reads, the emails of each moment and the jobs.
export interface Card { id: string; slug: string; kind: PublicKind; title: string; business: string; style: string; town: string | null; region: string; price_cents: number | null; price_unit: string | null; offers: string[]; /** what its own website states: factLines() of the kit writes them */ facts: Facts; photo: string | null; /** whose website the photos stand on; nothing for photos the business gave us */ photo_from?: { name: string; url: string } | null; claimed: boolean; url: string | null }
export interface Found { total: number; items: Card[]; town: string | null; pages?: number }
export interface PageItem extends Card { description: string | null; capacity: number | null; price_seen_at: string | null; from_site: boolean; photos: string[]; single: boolean; /** its owner keeps its calendar here; false: we do not know its available days */ calendar: boolean; /** what its owner states about this one: facts, and the house rules */ details: Facts & { rules?: string }; taken: Array<[string, string]> }
export interface BusinessPage { id: string; slug: string; name: string; style: string; kinds: Kind[]; region: string; town: string | null; town_slug: string | null; lat: number | null; lng: number | null; offers: string[]; facts: Facts; about: string | null;
  claimed: boolean; /** a request reaches them by itself; if not, our team contacts them */ direct: boolean; rich: boolean; checked_at: string | null; updated_at: string; from_map: boolean; /** a public tourism registry has it */ registry: boolean; /** when we listed it */ since: string; claimed_at: string | null; answer_hours: number; /** the middle time to its last answers, from three on */ answers: { n: number; hours: number } | null; items: PageItem[] }

/** The middle of the area most visitors look in. */
export const NEAR = { lat: 43.7, lng: -79.4 };
export const findList = (q: { kind: PublicKind; region?: string; town?: string; lat?: number; lng?: number; page?: number; size?: number }): Promise<Found> => cached(`supply:${JSON.stringify(q)}`, () => rpc<Found>('supply_list', { p: q }));
export const findRegions = (kind: PublicKind): Promise<Array<{ region: string; n: number }>> => cached(`supply-regions:${kind}`, () => rpc('supply_places', { p_kind: kind, p_region: null }));
export const findTowns = (kind: PublicKind, region: string): Promise<Array<{ slug: string; town: string; n: number }>> => cached(`supply-towns:${kind}:${region}`, () => rpc('supply_places', { p_kind: kind, p_region: region }));
export const businessPage = (slug: string): Promise<BusinessPage | null> => (/^[a-z0-9][a-z0-9-]{1,119}$/.test(slug) ? rpc<BusinessPage | null>('supply_page', { p_slug: slug }).then((b) => b && { ...b, direct: b.claimed || (b.direct && openMail()) }) : Promise.resolve(null));
export interface PriceRange { unit: string; n: number; low: number; high: number }
/** The price range of a kind in a place, from the listings that show a price: [] with fewer than three (0156). */
export const findPrices = (kind: PublicKind, region?: string, town?: string): Promise<PriceRange[]> => cached(`supply-prices:${kind}:${region ?? ''}:${town ?? ''}`, () => rpc<PriceRange[]>('supply_prices', { p_kind: kind, p_region: region ?? null, p_town: town ?? null })).catch(() => []);
/** Others of the same kind near a business: by distance, or in its town when we have no point for it. */
export async function nearBusiness(b: BusinessPage): Promise<Card[]> {
  const where = b.lat === null || b.lng === null ? { region: b.region, ...(b.town_slug ? { town: b.town_slug } : {}) } : { lat: Number(b.lat), lng: Number(b.lng) };
  const r = await findList({ kind: b.items[0]!.kind, ...where, size: 7 }).catch(() => null);
  return r?.items.filter((c) => c.slug !== b.slug).slice(0, 6) ?? [];
}
export const supplyPages = (): Promise<Array<{ path: string; lastmod: string }>> => cached('supply-sitemap', () => rpc('supply_sitemap'));

/** One page of the feed Ajar reads (kit supply): addresses made absolute. */
export async function feedPage(cursor: string | null): Promise<{ v: 1; items: unknown[]; next: string | null }> {
  const f = await rpc<{ v: 1; items: Array<Record<string, unknown> & { path: string; photos: string[] | null }>; next: string | null }>('supply_feed', { p_cursor: cursor });
  const abs = (u: string) => (u.startsWith('/') ? origin() + u : u);
  return { v: 1, next: f.next, items: f.items.map(({ path, photos, ...i }) => ({ ...i, url: origin() + path, photos: (photos ?? []).map(abs) })) };
}

// ---------------------------------------------------------------- the public forms (through capture.ts: bot check, phone, rate key)
export interface SupplyForm { form: 'supply_request' | 'supply_claim' | 'supply_join'; name?: string; email?: string; phone?: string | null; message?: string; listing?: string; check_in?: string; check_out?: string; guests?: number; pick?: string; role?: string; detail?: Record<string, unknown> }
export async function supplyForm(f: SupplyForm, rateKey: string | null): Promise<Record<string, unknown>> {
  if (f.form === 'supply_request') {
    const id = /^[0-9a-f-]{36}$/.test(f.listing ?? '') ? f.listing! : '00000000-0000-0000-0000-000000000000';
    const r = await rpc<{ number: string; item: string; business: string; claimed: boolean; ask_id: string }>('supply_request_new',
      { p: { item_id: id, from: f.check_in, to: f.check_out, guests: f.guests, name: f.name, email: f.email, phone: f.phone, message: f.message, details: f.detail ?? {}, pick: f.pick ?? null }, p_rate_key: rateKey });
    // stored already: an email that cannot queue never loses the request
    let sent = false;
    try { sent = await askMail(r.ask_id); } catch { console.error('a request email could not be queued'); }
    try {
      await queueMail(f.email!, sent ? 'supply_request_received' : 'supply_request_by_team', { name: f.name, number: r.number, item: r.item, business: r.business, from: f.check_in!, to: f.check_out || f.check_in!, guests: f.guests }, r.number);
    } catch { console.error('a request email could not be queued'); }
    return { number: r.number, business: r.business, sent };
  }
  if (f.form === 'supply_claim') {
    if (f.role !== 'remove' && f.role !== 'photos') return { sent: true, ...(await startClaim({ slug: f.listing ?? '', email: f.email ?? '', name: f.name }, rateKey)) };
    const r = await rpc<ClaimLink | null>('supply_claim_ask', { p_slug: f.listing ?? '', p_email: f.email ?? '', p_why: f.role, p_rate_key: rateKey });
    if (r) later(() => claimMail({ ...r, why: f.role === 'photos' ? 'photos' : undefined }));
    return { sent: true };
  }
  const r = await rpc<{ token: string; email: string; name: string | null } | null>('supply_join', { p_email: f.email ?? '', p_name: f.name ?? '', p_rate_key: rateKey });
  if (r) await queueMail(r.email, 'account_sign_in', { name: r.name, url: `/account-link/${r.token}?next=${encodeURIComponent('/account/listings/new')}` });
  return { sent: true };
}
interface ClaimLink { token: string; email: string; name: string; /** its page shows photos of its own website now */ photos: boolean; /** it asked for the link to remove its photos */ why?: 'photos' }
/** The claim page with "Remove my photos" first. */
export const photosPath = (token: string): string => `/claim/${token}?do=photos`;
export const claimMail = (r: ClaimLink) => queueMail(r.email, 'supply_claim_link', { name: r.name, url: r.why ? photosPath(r.token) : `/claim/${r.token}`, photosUrl: r.photos && !r.why ? photosPath(r.token) : null, photos: !!r.why });

// ---------------------------------------------------------------- the emails of each moment
interface Ask { ask_id: string; to: string; name: string; claimed: boolean; token: string | null; item: string; number: string; from: string; to_date: string; guests: number | null; message: string | null; seen_url: string | null; region: string }
const mailAddress = async (): Promise<string> => (await rpc<string | null>('setting_text', { p_key: 'supply_mail_address' })) ?? '';
/** Emails to a business with no account leave only from their own sending address, with a signed unsubscribe link: a complaint never touches booking emails. */
const openMail = (): boolean => !!env('LINK_SIGNING_KEY');
/** Tells the business that is asked now; false when nobody was told but our own team. With no account and no address we may use, the database makes a Sales To do instead. */
export async function askMail(ask: string): Promise<boolean> {
  const a = await rpc<Ask | null>('supply_ask_mail', { p_ask: ask, p_open: openMail() });
  if (!a) return false;
  const d = { name: a.name, item: a.item, number: a.number, from: a.from, to: a.to_date, guests: a.guests, message: a.message };
  if (a.claimed) await queueMail(a.to, 'supply_ask', { ...d, url: '/account/listings#requests' }, a.ask_id);
  else await queueMail(a.to, 'supply_ask_open', { ...d, url: `/claim/${a.token}`, seenUrl: a.seen_url, address: await mailAddress() }, a.ask_id, unsubscribeUrl(a.to));
  await rpc('supply_mailed', { p_id: a.ask_id });
  return true;
}
interface Answered { yes: boolean; number: string; to: string; name: string; item: string; business: string; slug: string; from: string; to_date: string; guests: number | null; note: string | null; business_email: string }
/** The business answered. Yes: both are told, neither gets the other's details, and a To do asks our team to arrange it. No: the job asks the next business within five minutes. */
async function answered(r: Answered): Promise<void> {
  if (!r.yes) return;
  const d = { name: r.name, number: r.number, item: r.item, business: r.business, from: r.from, to: r.to_date, guests: r.guests, note: r.note };
  await queueMail(r.to, 'supply_request_accepted', { ...d, url: `/find/b/${r.slug}` }, r.number);
  await queueMail(r.business_email, 'supply_booked', { ...d, name: r.business, url: '/account/listings#requests' }, r.number);
}

/** Staff answered a posted listing: its owner is told. */
export async function decidedMail(r: Record<string, unknown>): Promise<void> {
  if (typeof r.to !== 'string') return;
  const title = String(r.title), car = r.kind === 'car', ok = r.published === true;
  await queueMail(r.to, 'supply_listing_decided', { name: r.name as string, title: ok ? (car ? 'Your car is with our partner' : 'Your listing is on the site') : 'Your listing needs a change', note: (r.note as string | null) ?? null,
    body: ok ? (car ? `We sent ${title} to our car rental partner. Their team contacts you to approve it.` : `${title} is live. We email you each time someone asks for dates.`) : `Please change this in ${title}, then reply to this email and we look again.`,
    url: ok && !car ? `/find/b/${String(r.slug)}` : '/account/listings' }).catch(() => console.error('a listing email could not be queued'));
}
/** Staff sent a business its link, or refused a claim (the other choices send nothing). */
export const linkMail = (r: Record<string, unknown>): Promise<void> => sendClaimMail(r.send as ClaimMail | null | undefined);

// ---------------------------------------------------------------- jobs of the minute tick
/** One email that fails never holds back the others: the database gives it again at the next run. */
async function each<T>(rows: T[], send: (r: T) => Promise<void>, undo?: (r: T) => Promise<unknown>): Promise<void> {
  let failed = 0;
  for (const r of rows) { try { await send(r); } catch { failed++; await undo?.(r); } }
  if (failed) throw new Error(`${failed} of ${rows.length} emails to businesses or visitors could not be queued`);
}
export async function chase(): Promise<void> {
  const r = await rpc<{ asks: string[]; none: Array<{ id: string; to: string; name: string; number: string; kind: PublicKind }> }>('supply_chase', { p_open: openMail() });
  const none = r.none.map((n) => async () => { await queueMail(n.to, 'supply_request_none', { name: n.name, number: n.number, kind: n.kind }, n.number); await rpc('supply_mailed', { p_id: n.id }); });
  await each([...r.asks.map((a) => async () => { await askMail(a); }), ...none], (send) => send());
}
/** A business with an account hears, at most once a day, that someone started a request or looked for a while. Never who (kit supplier-leads). */
export async function interest(): Promise<void> {
  const due = await rpc<Array<{ business_id: string; to: string; name: string; n: number; items: string[] }>>('supply_interest_due');
  await each(due, (b) => queueMail(b.to, 'supply_interest', { name: b.name, n: b.n, items: b.items, url: '/account/listings#interest' }, `${b.business_id}:${torontoToday()}`), (b) => rpc('biz_lead_undo', { p_business: b.business_id }));
}
export async function invites(): Promise<void> {
  // a missing key would stop the invitations without a word: three failures in a row raise the site health alert
  if (!openMail()) {
    if (await rpc<string | null>('setting_text', { p_key: 'supply_invites_on' }) === 'true') throw new Error('invitations are on, but LINK_SIGNING_KEY is not set');
    return;
  }
  const due = await rpc<Array<{ id: string; to: string; name: string; slug: string; token: string; kind: Kind; seen_url: string | null; photos: boolean }>>('supply_invites_take', { p_limit: 5 });
  const address = due.length ? await mailAddress() : '';
  await each(due, (b) => queueMail(b.to, 'supply_invite', { name: b.name, page: `/find/b/${b.slug}`, url: `/claim/${b.token}`, photosUrl: b.photos ? photosPath(b.token) : null, seenUrl: b.seen_url, address }, b.id, unsubscribeUrl(b.to)),
    (b) => rpc('supply_invite_undo', { p_business: b.id }));
}
/** The files of dropped photos leave the store, and those no save ever used. */
export async function purgePhotos(): Promise<void> {
  await rpc('uploads_sweep', { p_owner: null });   // files sent for a save that never came (0192)
  const keys = await rpc<string[]>('supply_files_gone', { p_done: [] });
  if (keys.length) { await removeFiles(keys); await rpc('supply_files_gone', { p_done: keys }); }
}
/** Ajar members' stays, boats, jet skis and chauffeurs, shown here and booked there. A read that fails changes nothing. AJAR_FEED_BASE is for tests only. */
export async function syncAjar(): Promise<void> {
  const items = await readFeed('ajar', { base: env('AJAR_FEED_BASE') });
  const r = await rpc<{ shown: number; odd: number }>('supply_ajar_sync', { p: items });
  if (r.shown < items.length * 0.9) throw new Error(`only ${r.shown} of ${items.length} listings from Ajar could be shown`);
}
interface DueCar { id: string; state: string | null; title: string; note: string | null; town: string; name: string; email: string | null; phone: string | null; agreed_at: string }
/** Cars people post here go to the car partner, which approves and rents them out (0122). Off until its key is set: Sales then sends each by hand. CARS_PARTNER_BASE is for tests only. */
export async function sendCars(): Promise<void> {
  const key = env('CARS_PARTNER_KEY');
  if (!key) return;
  const url = `${env('CARS_PARTNER_BASE') ?? 'https://carmacars.ca'}/api/channel/v1/cars`, headers = { authorization: `Bearer ${key}`, 'content-type': 'application/json' };
  for (const c of await rpc<DueCar[]>('supply_cars_due', { p_limit: 10 })) {
    let state: string | null = null, refused: string | null = null;
    // their site is down, busy or does not take our key: stop, nothing is counted against a car, and the job's failure is seen
    const res = c.state ? await fetch(`${url}?ref=${c.id}`, { headers, signal: AbortSignal.timeout(15_000) })
      : await fetch(url, { method: 'POST', headers, signal: AbortSignal.timeout(15_000), body: JSON.stringify({ ref: c.id, title: c.title, note: c.note, town: c.town, owner: { name: c.name, email: c.email, phone: c.phone }, agreed_text: CAR_AGREE, agreed_at: c.agreed_at }) });
    const r = await res.json().catch(() => null) as { data?: { status?: unknown }; message?: unknown } | null;
    if (res.ok && CAR_STATES.includes(r?.data?.status as string)) state = r!.data!.status as string;
    else if (res.status === 400 && typeof r?.message === 'string' && !r.message.startsWith('Too many')) refused = r.message;
    else throw new Error(`the car partner answered ${res.status}`);
    const sent = await rpc<Record<string, unknown> | null>('supply_car_answer', { p_id: c.id, p_state: state, p_refused: refused });
    if (sent) await decidedMail(sent);
  }
}
export const priceOf = (dollarsText: string): number | null => { const n = Number(amountText(dollarsText)); return dollarsText.trim() && Number.isFinite(n) ? Math.round(n * 100) : null; };

/** The fields of the details form (app.supply_details turns them into facts). */
const DETAILS = ['checkin', 'checkout', 'min', 'season_from', 'season_to', 'rules'];
export const uuid = (v: string): string => (/^[0-9a-f-]{36}$/.test(v) ? v : '00000000-0000-0000-0000-000000000000');
/** Saves a person's listing, from the site's form or the app's: the words to show when the price cannot be read, else what was saved. A form without the `rules` field keeps the saved details. */
export async function saveItem(session: string, s: (k: string) => string, on: (k: string) => boolean, details: boolean): Promise<{ id: string; new: boolean } | string> {
  const n = Number(s('capacity')), raw = s('price'), price = priceOf(raw);
  if (raw && price === null) return 'Type the price as a number, for example 120.';
  return rpc<{ id: string; new: boolean }>('supply_item_save', { p_session: session, p: { ...(s('id') ? { id: uuid(s('id')) } : {}), ...(s('business_id') ? { business_id: uuid(s('business_id')) } : {}), business: s('business'), website: s('website'), kind: s('kind'), town: s('town'), region: s('region'),
    title: s('title'), description: s('description'), price_cents: price, price_unit: s('price_unit'), capacity: Number.isInteger(n) && n > 0 ? n : null, single: on('single'), share_ok: on('share_ok'),
    ...(details ? { details: Object.fromEntries(DETAILS.map((k) => [k, s(k)])) } : {}) } });
}
/** A business answers a request, and the visitor is told when it is a yes. */
export async function answerAsk(session: string, ask: string, yes: boolean, note: string): Promise<void> {
  const r = await rpc<Answered>('supply_answer', { p_session: session, p_ask: uuid(ask), p_yes: yes, p_note: note });
  await answered(r).catch(() => console.error('an answer email could not be queued'));
}
