import { pageField } from '@almash/kit/track';
import 'server-only';
import { randomBytes, randomInt } from 'node:crypto';
import { leadOp } from '@almash/kit/leads/server';
import { addressKey } from '@almash/kit/security';
import { eTransferSteps, readDropInToken } from '@almash/kit/payments';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { firstSteps, ownHost } from '@/features/site/booking-steps';
import { ASK_PERSON, cancelWords, QUICK } from '@/features/site/chat-answers';
import { amenities } from '@/lib/amenities';
import { cleanSlugs, similarTo, toCard, type Card, type ListCard } from '@/lib/cards';
import { dayClock } from '@/lib/clock';
import { nudgeFor, weekEnd, type QuoteLines } from '@/lib/quote-nudge';
import type { CardOpen } from '@/lib/card-open';
import { cardPage } from '../card-page';
import { fakeHold } from '../deposit-hold';
import { capture, cleanInput, FormProblem } from '../capture';
import { openRoles, CENTRAL } from '../careers';
import { clientIp, env, isProduction, origin, rateIp } from '../env';
import { drawGame } from '../game';
import { unsubscribeValid } from '../mail';
import { appGames } from '@/features/games/rules';
import { datesPassed } from '@/features/site/stay-words';
import { torontoToday } from '@/lib/toronto-day';
import { nounOf, readBrowse, SORTS } from '@/lib/browse';
import { browse } from '../browse';
import { catalogue, gatedPages, giftsOnSale, listingPage, listingReviews, myRequest, settings } from '../public';
import { paymentEvent, payProvider, startPayment, stayMail, type MailRow } from '../stays';
import { invoiceSaidPut, spendGift } from '../invoices';
import { giftUsed } from '@/lib/invoice';
import { leadsDeps } from '../leads';
import { bookCall, cancelCall, readCall } from '../calls';
import type { CallView } from '@/lib/call-times';
import { visitorKey } from '../visitor';
import { chatKey, leaveEmail, readChat, sayInChat } from '../site-chat';
import { savedCards, saveForGuest } from '../saved';
import { settleCard } from '../actions/pay';
import { foldEmail } from '@/features/mobile/contract';
import type { Ctx, Handler } from './kit';
import { body, fail, json, parseBody, S } from './kit';
import { attestOn, proofOk, REFUSED } from './attest';
import { phoneChat } from './flows/chat';
import { agreementTokenOk, bodyUpTo, dayOk, formOk, offerTokenOk, paymentIdOk, payStep, readSign, slugOk, tipBackOk, type PayStep } from './flows/rules';

// Native API handlers for the flows slice, keyed 'METHOD /path' like the routes in src/features/mobile/routes/flows.ts.
// Every rule is the site's: the same database functions and server helpers the pages and actions call. The guest flows
// are by private link token (as on the site); the owner agreement needs the owner's bearer session.
const SIGN_BODY = 90_000;
const typed = (b: Record<string, unknown>, k: string, max: number): string => (typeof b[k] === 'string' || typeof b[k] === 'number' ? String(b[k]).trim().slice(0, max) : '');
const abs = (p: string): string => (p.startsWith('http') ? p : `${origin()}${p}`);
const addr = async (req: Request) => (await addressKey(rateIp(req.headers), env('VISITOR_SALT') ?? 'local')) ?? 'none';
const ipKey = async (req: Request) => addressKey(clientIp(req.headers), env('VISITOR_SALT') ?? 'local');
const within = async (key: string, max: number, window: string) => rpc<boolean>('rate_check', { p_key: key, p_max: max, p_window: window }).catch(() => false);
const callFor = (token: string, v: CallView) => ({ ...v, ics_url: `${origin()}/api/call-ics/${token}` });
const NOT_FOUND = 'This link is not valid any more.';
const NO_PHOTO = '/studio/coming-soon.jpg';
/** A place's card for the phone: whole photo addresses, the "photos coming soon" picture when there is none, amenities by name. */
const phoneCard = (l: Card) => { const c = toCard(l); return { ...c, images: (c.images.length ? c.images : [NO_PHOTO]).map(abs), amenities: amenities(c.amenities).map((a) => a.label) }; };

/** The payment of an offer, started the way the site does (startPayment), as the step the app shows next. */
async function payFor(token: string): Promise<{ step: PayStep } | { error: string }> {
  try {
    const step = payStep((await startPayment(token)).url);
    return step ? { step } : { error: 'The payment page could not open. Please try again in a moment.' };
  } catch (e) {
    if (e instanceof Error && e.message === 'not-open') return { error: 'Card payment is not open yet. Your agreement is signed and we will email you how to pay.' };
    if (e instanceof Error && e.message === 'provider') return { error: 'The payment page could not open. Your agreement is signed. Please try the payment again.' };
    throw e;
  }
}

interface Offer { offer_token: string; status: string; expired: boolean; expires_at: string; quote: { nights: number; lines: Array<{ code: string; label: string; amount_cents: number }>; total_cents: number }; total_cents: number; deposit_cents: number; pay_now_cents: number;
  message: string | null; number: string; booking_status: string; check_in: string; check_out: string; guests: number; guest_name: string | null; signed: boolean; due_cents: number; paid: boolean; booking_token: string; agreement: string; agreement_reviewed: boolean;
  listing: { title: string; location: string; slug: string }; payments_enabled: boolean;
  next_token: string | null; shut: string | null; can_ask_again: boolean; asked_again: boolean; credit_cents: number }

async function cardView(c: Ctx): Promise<Response> {
  const id = c.id!, offer = c.url.searchParams.get('offer'), back = c.url.searchParams.get('back');
  const stay = tipBackOk(back) ? back : null, asked = c.url.searchParams.get('claim'), claim = stay && c.session && paymentIdOk(asked) ? asked : null, hold = !asked && stay && c.url.searchParams.get('hold') === '1' ? stay : null, tip = asked || hold ? null : stay, forOffer = offerTokenOk(offer) ? offer : null;
  const gone = () => fail('not_found', `This payment page is not open any more. Start again from your ${stay ? 'stay' : 'offer'}.`, 404);
  if (!paymentIdOk(id) || (!forOffer && !tip && !claim && !hold)) return gone();
  let o: CardOpen | null;
  try { o = await cardPage(id, claim ? { claim, session: c.session! } : hold ? { hold } : tip ? { tip } : { offer: forOffer! }); }
  catch (e) { return fail('refused', e instanceof DbRefusal ? e.message : 'The card form could not open. Please try again in a moment: you are never charged twice.', 422); }
  if (!o || o.state === 'closed' || o.state === 'go') return gone();
  // no form and no "done" while the bank is working on it
  if (o.state === 'checking') return fail('refused', 'Your payment is being checked. Please do not pay again. We email you when it is done.', 409);
  const i = o.intent, sheet = o.state === 'pay' ? readDropInToken(o.token) : null;
  return json({ ok: true, data: { amount_cents: i.amountCents, currency: i.currency, kind: claim ? 'claim' : hold ? 'hold' : tip ? 'tip' : 'stay', done: o.state === 'done', sheet: sheet ? { env: sheet.env, intent: sheet.intent, secret: sheet.secret, currency: sheet.currency, customer: sheet.customer, save: sheet.save, mode: sheet.mode } : null, offer: forOffer, back: stay } });
}

export const HANDLERS: Record<string, Handler> = {
  'GET /flows/site': async () => {
    const [s, chat, gift_cards] = await Promise.all([settings(), readChat(null, null).then((c) => c.on, () => false), giftsOnSale()]), kinds = appGames(s.game_kinds);
    return json({ ok: true, data: { chat, gift_cards, contact_email: s.contact_email, phone: s.phone_e164, whatsapp: s.whatsapp_on === true, reply_promise: s.reply_promise, fee_tiers: s.fee_tiers, categories: s.categories, brand: s.brand_name, phone_box: s.phone_box,
      game: s.game_enabled && kinds.length ? { kinds, after_seconds: s.game_trigger_seconds, code_days: s.game_code_days } : null } });
  },
  // /book: the one list of the page, with the same filters in the address (src/lib/browse.ts)
  'GET /book': async ({ url }) => {
    const state = readBrowse(url.searchParams), r = await browse(state).catch(() => null);
    if (!r) return fail('refused', 'The list could not be loaded. Pull down to try again.', 503);
    const card = (l: ListCard) => (l.url ? { ...l, images: l.images.map(abs), url: abs(l.url) } : { ...phoneCard(l as Card), kind: l.kind });
    return json({ ok: true, data: { ...r, cards: r.cards.map(card), near: r.near.map(card), state, sorts: SORTS, noun: nounOf(state) } });
  },
  'GET /book/:id': async ({ id }) => {
    if (!slugOk(id)) return fail('not_found', 'This place is not available.', 404);
    const l = await listingPage(id).catch(() => null);
    if (!l) return fail('not_found', 'This place is not available.', 404);
    const [all, gated, reviews, s] = await Promise.all([catalogue().catch(() => []), l.is_sample || !l.property_type ? [] : gatedPages().catch(() => []), l.is_sample ? null : listingReviews(l.slug).catch(() => null), settings()]);
    const place_links = gated.filter((g) => [l.city_id, l.area_id].some((p) => p && g.path === `/rentals/${l.property_type}/${p}`)).map((g) => ({ path: g.path, title: g.title }));
    return json({ ok: true, data: { ...l, images: (l.images.length ? l.images : [NO_PHOTO]).map(abs), amenities: amenities(l.amenities).map((a) => a.label), cancel: l.category === 'property' ? cancelWords(s.cancellation_tiers).trim() : '', similar: similarTo(l, all).map(phoneCard), reviews, place_links, host: ownHost(l, s.reply_promise), steps: firstSteps(), reply_promise: s.reply_promise, contact_email: s.contact_email, phone: s.phone_e164, whatsapp: s.whatsapp_on === true, add_ons: l.category === 'property' && !l.is_sample } });
  },
  'GET /book/:id/quote': async (c) => {
    const q = c.url.searchParams, a = q.get('check_in') ?? '', b = q.get('check_out') ?? '', guests = Number(q.get('guests') ?? '1');
    if (!slugOk(c.id) || !dayOk(a) || !dayOk(b)) return fail('bad_request', 'Pick your dates.', 400);
    if (!(await within(`quote:${await addr(c.req)}`, 120, '1 hour'))) return fail('rate', 'Please wait a moment and try again.', 429);
    try {
      const g = Number.isInteger(guests) && guests > 0 ? guests : 1;
      const r = await rpc<Record<string, unknown> | null>('quote_public', { p_slug: c.id, p_in: a, p_out: b, p_guests: g });
      // REQ-103: the same weekly stay nudge as the site's /api/quote
      const w = r && weekEnd(a, b);
      const week = w ? await rpc<QuoteLines | null>('quote_public', { p_slug: c.id, p_in: a, p_out: w, p_guests: g }).catch(() => null) : null;
      if (r) r.nudge = nudgeFor(a, b, r as unknown as QuoteLines, week);
      if (r && r.free === false) r.open = await rpc('next_open_dates', { p_slug: c.id, p_in: a, p_out: b }).catch(() => []);
      return r ? json({ ok: true, data: r }) : fail('not_found', 'This place is not available.', 404);
    } catch (e) { return fail('bad_request', e instanceof DbRefusal ? e.message : 'The price could not be worked out. Please try again.', 400); }
  },
  'POST /date-watch': async (c) => {
    const b = await body(c.req), str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
    try { return json({ ok: true, data: await rpc('date_watch_add', { p: { listing: str(b.listing, 100), check_in: str(b.check_in, 10), check_out: str(b.check_out, 10), email: foldEmail(b.email) }, p_rate_key: await addr(c.req), p_session: c.session ?? null }) }); }
    catch (e) { return fail('bad_request', e instanceof DbRefusal ? e.message : 'We could not save that. Please try again.', 400); }
  },
  'GET /saved': async (c) => json({ ok: true, data: { cards: (await savedCards(cleanSlugs(c.url.searchParams.get('s') ?? ''))).map(phoneCard) } }),
  'POST /saved': async (c) => {
    const slugs = await saveForGuest(c.session, await body(c.req));
    return slugs ? json({ ok: true, data: { slugs } }) : fail('auth', 'Sign in to keep this list on your account.', 401);
  },
  // the prize games: the website's own draw, with its limits and its on and off setting
  'POST /game': async (c) => {
    const kinds = appGames((await settings()).game_kinds), wanted = (await body(c.req)).game;
    if (!kinds.length) return fail('not_found', 'The prize game is closed for now.', 404);
    const r = await drawGame(c.req.headers, kinds.find((k) => k === wanted) ?? kinds[randomInt(kinds.length)]!);
    if ('error' in r) return fail('bad_request', r.error, 400);
    return r.play ? json({ ok: true, data: { ...r.play, games: appGames(r.play.games) } }) : fail('not_found', 'The prize game is closed for now.', 404);
  },
  // the public forms. The site checks a Turnstile token; the app has no web page to show one on, so this path skips only
  // that check and adds a limit of 10 forms an hour per address (the database's own limit still applies on top).
  // A prize claim names its visitor, as on the site: only the phone that played may claim.
  // Where app attestation is on (setting app_attest, on by default on the live site) the phone must send a valid proof of the real app bound to a one-use nonce first.
  'POST /forms/:id': async (c) => {
    if (!formOk(c.id)) return fail('not_found', 'Not found.', 404);
    if (!(await within(`m:form:${await addr(c.req)}`, 10, '1 hour'))) return fail('rate', 'Too many tries. Wait a while.', 429);
    // the exact body string is kept: the proof is bound to its hash
    const raw = await c.req.text();
    if (raw.length > 16 * 1024) return fail('bad_request', 'That request could not be read.', 400);
    if (await attestOn() && !(await proofOk(c.req, raw))) return fail('refused', REFUSED, 403);
    const b = parseBody(raw);
    // the kind's own questions arrive as fields named need_<key>, in every app build
    const needs = Object.fromEntries(Object.entries(b).filter(([k]) => k.startsWith('need_')).map(([k, v]) => [k.slice(5), String(v ?? '')]));
    const input = cleanInput({ ...b, detail: { ...(b.detail as object | undefined), ...needs }, form: c.id, path: pageField(b.path), origin: { utm_source: 'boook_app', landing: pageField(b.path, 120) ?? 'app' } });
    try { return json({ ok: true, data: await capture(input, { ip: c.ip, visitor: c.id === 'game_claim' ? await visitorKey(c.req.headers) : null }, { app: true }) }); }
    catch (e) { if (e instanceof FormProblem) return fail('bad_request', e.message, 400); throw e; }
  },
  // kit leads (REQ-123), the same rules as the site's /api/leads
  'POST /leads': async (c) => {
    const r = await leadOp(leadsDeps(c.req.headers, { account: async () => c.me?.id ?? null }), await body(c.req));
    return r.status >= 400 ? fail(r.status === 429 ? 'rate' : 'bad_request', String(r.body.message ?? 'That could not be saved.'), r.status) : json({ ok: true, data: {} });
  },
  // the site's chat, in the words of the kit's talk (useVisitorChat). The secret of the conversation stays on the phone.
  'POST /chat': async (c) => {
    const b = await body(c.req), token = typeof b.token === 'string' && /^[0-9a-f]{64}$/.test(b.token) ? b.token : null;
    const after = Number(b.after) || 0, page = pageField(b.page) ?? '', poll = (chat: Parameters<typeof phoneChat>[0]) => json({ ok: true, data: phoneChat(chat, after, QUICK) });
    if (b.action === 'hello') return json({ ok: true, data: { ok: true, greeting: 'Ask about a place, dates, prices or anything else. Common questions get an answer at once; a person on our team answers the rest here.', choices: [...QUICK] } });
    if (b.action === 'open') return (await readChat(null, null)).on ? json({ ok: true, data: { ok: true, token: randomBytes(32).toString('hex'), status: 'ai', has_contact: Boolean(c.me), messages: [] } }) : fail('refused', 'Chat is closed right now. Please use the contact form.', 409);
    if (!token) return fail('bad_request', 'Close the chat and open it again.', 400);
    const key = chatKey(token);
    try {
      if (b.action === 'poll') return poll(await readChat(key, c.me?.id ?? null));
      if (b.action === 'typing') return json({ ok: true, data: { ok: true } });
      if (b.action === 'contact') { await leaveEmail(key, c.req.headers, String(b.email ?? '').trim().slice(0, 200), page, c.me?.id ?? null); return json({ ok: true, data: { ok: true } }); }
      const words = b.action === 'person' ? ASK_PERSON : b.action === 'send' && typeof b.text === 'string' ? b.text.slice(0, 2000) : null;
      return words === null ? fail('bad_request', 'Type your message.', 400) : poll(await sayInChat(key, c.req.headers, { body: words, name: c.me?.name ?? '', email: c.me?.email ?? '', page, customer: c.me?.id ?? null }));
    } catch (e) { if (e instanceof DbRefusal) return fail('refused', e.message, 422); throw e; }
  },
  'GET /requests/:id': async ({ id }) => {
    if (!offerTokenOk(id)) return fail('not_found', NOT_FOUND, 404);
    const [r, s] = await Promise.all([myRequest(id).catch(() => null), settings()]);
    const past = r ? datesPassed(r as { status: string; check_in: string }, torontoToday()) : false;
    return r ? json({ ok: true, data: { ...r, past, ...(past ? { offer_token: null } : {}), reply_promise: s.reply_promise, contact_email: s.contact_email } }) : fail('not_found', NOT_FOUND, 404);
  },
  // a call with an owner or a partner (0283), the same page as /call/[token]
  'GET /calls/:id': async ({ id }) => { const v = id ? await readCall(id) : null; return v ? json({ ok: true, data: callFor(id!, v) }) : fail('not_found', NOT_FOUND, 404); },
  'POST /calls/:id/book': async (c) => {
    const b = await body(c.req), r = await bookCall(c.id ?? '', String(b.slot ?? '').slice(0, 40), String(b.phone ?? '').slice(0, 40), c.req.headers);
    return 'error' in r ? fail('refused', r.error, 422) : json({ ok: true, data: callFor(c.id!, r.view) });
  },
  'POST /calls/:id/cancel': async (c) => { const r = await cancelCall(c.id ?? '', c.req.headers); return 'error' in r ? fail('refused', r.error, 422) : json({ ok: true, data: callFor(c.id!, r.view) }); },
  'GET /offers/:id': async (c) => {
    if (!offerTokenOk(c.id)) return fail('not_found', NOT_FOUND, 404);
    const o = await rpc<Offer | null>('offer_view', { p_token: c.id });
    if (!o) return fail('not_found', NOT_FOUND, 404);
    if (['cancelled', 'declined', 'completed'].includes(o.booking_status)) o.due_cents = 0;
    // cards off (or sent here to pay by e-Transfer): the steps instead of the card button
    const cfg = o.due_cents > 0 && (c.url.searchParams.get('pay') === 'etransfer' || !payProvider()) ? await settings() : null;
    const etransfer = cfg ? { steps: eTransferSteps({ email: cfg.etransfer_email, reference: o.number, amountCents: o.pay_now_cents })?.steps ?? null, help: cfg.contact_email } : null;
    return json({ ok: true, data: { ...o, expires_label: dayClock(o.expires_at), etransfer, ics_url: `${origin()}/api/booking-ics/${o.booking_token}` } });
  },
  'POST /offers/:id/sign': async (c) => {
    if (!offerTokenOk(c.id)) return fail('not_found', NOT_FOUND, 404);
    const b = await bodyUpTo(c.req, SIGN_BODY), s = readSign(b);
    if (!s.ok) return fail('bad_request', s.error, 400);
    const r = await rpc<MailRow & { already: boolean }>('offer_sign', { p_token: c.id, p_name: s.name, p_agree: s.agree, p_ip_key: await ipKey(c.req), p_drawn: s.drawn });
    if (!r.already) await stayMail('stay_agreement_signed', r, `signed:${r.booking_id}`);
    const p = await payFor(c.id);
    return 'error' in p ? fail('refused', p.error, 422) : json({ ok: true, data: { signed: true, pay: p.step } });
  },
  'POST /offers/:id/pay': async (c) => {
    if (!offerTokenOk(c.id)) return fail('not_found', NOT_FOUND, 404);
    const p = await payFor(c.id);
    return 'error' in p ? fail('refused', p.error, 422) : json({ ok: true, data: { pay: p.step } });
  },
  // "I sent the e-Transfer": Finance looks for it. It records no payment (0263)
  'POST /offers/:id/etransfer-said': async (c) => {
    if (!offerTokenOk(c.id)) return fail('not_found', NOT_FOUND, 404);
    await rpc('etransfer_said_put', { p_token: c.id });
    return json({ ok: true, data: {} });
  },
  'POST /offers/:id/gift': async (c) => {
    if (!offerTokenOk(c.id)) return fail('not_found', NOT_FOUND, 404);
    const r = await spendGift(c.id, typed(await body(c.req), 'code', 40), await addr(c.req));
    return 'error' in r ? fail('refused', r.error, 422) : json({ ok: true, data: { said: giftUsed(r) } });
  },
  'POST /invoices/:id/said': async (c) => {
    if (!offerTokenOk(c.id)) return fail('not_found', 'This page was not found.', 404);
    await invoiceSaidPut(c.id);
    return json({ ok: true, data: {} });
  },
  'POST /offers/:id/ask-again': async (c) => {
    if (!offerTokenOk(c.id)) return fail('not_found', NOT_FOUND, 404);
    return json({ ok: true, data: await rpc('offer_ask_again', { p_token: c.id }) });
  },
  'GET /pay/card/:id': cardView,
  'POST /pay/card/:id': async (c) => {
    if (!paymentIdOk(c.id)) return fail('not_found', 'This payment was not found. Start again from your offer.', 404);
    const r = await settleCard(c.id);
    return r.ok ? json({ ok: true, data: {} }) : fail('refused', r.message ?? 'The payment could not be confirmed.', 422);
  },
  'GET /pay/test/:id': async (c) => {
    const offer = c.url.searchParams.get('offer'), back = c.url.searchParams.get('back');
    if (isProduction() || payProvider() !== 'fake' || !paymentIdOk(c.id) || (!offerTokenOk(offer) && !tipBackOk(back))) return fail('not_found', 'Not found.', 404);
    return json({ ok: true, data: { offer: offerTokenOk(offer) ? offer : null, back: tipBackOk(back) ? back : null } });
  },
  // the stand-in payment page outside production: marks the pending payment paid or failed exactly as the provider's event would
  'POST /pay/test/:id': async (c) => {
    if (isProduction() || payProvider() !== 'fake') return fail('not_found', 'Not found.', 404);
    const b = await body(c.req), t = offerTokenOk(b.offer) ? b.offer : null, back = tipBackOk(b.back) ? b.back : null;
    if (!paymentIdOk(c.id) || (!t && !back)) return fail('bad_request', 'Not found.', 400);
    const failed = b.outcome === 'fail';
    if (await fakeHold(c.id, failed) !== null) return json({ ok: true, data: { paid: !failed } });
    await paymentEvent({ event_id: `fake_evt_${c.id}_${failed ? 'fail' : 'paid'}`, type: failed ? 'failed' : 'paid', payment_id: c.id, payment_intent: `fake_pi_${c.id}`, customer: 'fake_cus' });
    return json({ ok: true, data: { paid: !failed } });
  },
  'POST /unsubscribe': async (c) => {
    const b = await body(c.req), e = typeof b.e === 'string' ? b.e.slice(0, 254) : '', t = typeof b.t === 'string' ? b.t.slice(0, 200) : '';
    if (!e && /^[a-f0-9]{64}$/.test(t) && await rpc<boolean>('date_watch_stop', { p_token: t })) return json({ ok: true, data: {} });
    if (!e || !t || !unsubscribeValid(e, t)) return fail('bad_request', 'This link has expired. Use the unsubscribe link in the latest BOOOK email, or write to us and we remove you by hand.', 400);
    await rpc('unsubscribe', { p_email: e });
    return json({ ok: true, data: {} });
  },
  'GET /careers': async () => { const { roles, live } = await openRoles(); return json({ ok: true, data: { roles, live, central: CENTRAL } }); },
  'GET /rewards': async () => json({ ok: true, data: await rpc('rewards_public', {}).catch(() => null) }),
  'GET /agreements/:id': async (c) => {
    if (!agreementTokenOk(c.id)) return fail('not_found', NOT_FOUND, 404);
    const home = await rpc<{ name: string | null } | null>('owner_home', S(c)).catch(() => null);
    if (!home) return fail('refused', 'This account has no properties with BOOOK.', 403);
    const a = await rpc<Record<string, unknown> | null>('owner_agreement', { ...S(c), p_token: c.id });
    return a ? json({ ok: true, data: { ...a, owner_name: home.name } }) : fail('not_found', NOT_FOUND, 404);
  },
  'POST /agreements/:id/sign': async (c) => {
    if (!agreementTokenOk(c.id)) return fail('not_found', NOT_FOUND, 404);
    if (!(await rpc<unknown>('owner_home', S(c)).catch(() => null))) return fail('refused', 'This account has no properties with BOOOK.', 403);
    const b = await bodyUpTo(c.req, SIGN_BODY), s = readSign(b);
    if (!s.ok) return fail('bad_request', s.error, 400);
    const sha = typeof b.sha256 === 'string' && /^[a-f0-9]{64}$/.test(b.sha256) ? b.sha256 : '';
    await rpc('owner_agreement_sign', { ...S(c), p_token: c.id, p_name: s.name, p_agree: s.agree, p_sha: sha, p_ip_key: await ipKey(c.req), p_drawn: s.drawn });
    return json({ ok: true, data: { signed: true } });
  }
};
