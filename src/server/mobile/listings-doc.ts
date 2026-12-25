import { factLines } from '@almash/kit/supply';
import { CAR_AGREE, CREDIT, factsFrom, offerWord, placeText, priceText, REGIONS, statusWord, styleWord, UNITS } from '../../features/supply/words.ts';
import { EXAMPLE, exampleCredit, exampleNote, exampleOf } from '../../lib/examples.ts';
import { addNights } from '../../lib/quote-nudge.ts';
import type { MyBusiness, MyRequest, Mine } from '../../features/supply/account.tsx';
import { bookingSteps, calendarWords, completeWords, detailValues, hostRows, itemFacts, itemName, minWords, monthChoices, needWord, priceOfItem, timeChoices } from '../../features/supply/page-words.ts';
import type { BusinessPage, Card, PageItem } from '../supply.ts';
import { acts, badge, card, f, form, kv, list, opts, text, warnCard, type Act, type Block, type Doc, type Field, type Item } from './staff/doc.ts';

// The app's screens for local businesses and people's own listings (REQ-119): the same facts, fields and words as the site's
// pages. Pure functions, so node --test runs them; the data and the writes are in listings.ts.
const A = (d: string, label: string, p: NonNullable<Act['p']> = {}, o: Partial<Act> = {}): Act => ({ do: d, label, p, ...o });
const doc = (path: string, title: string, lead: string | undefined, ...blocks: Array<Block | null | false>): Doc => ({ path, title, ...(lead ? { lead } : {}), blocks: blocks.filter(Boolean) as Block[] });
const link = (label: string, go: string): Block => ({ t: 'link', label, go });
const pictures = (ids: string[], alt: string): Block | null => (ids.length ? { t: 'files', ids, alt, base: 'supply' } : null);
const days = (from: string, to: string) => (from === to ? from : `${from} to ${to}`);
const MINE = '/account/listings';

/** `near`: others of the same kind close by. `site`: the site's own address, for photos and the shared link. */
export function businessDoc(b: BusinessPage, near: Card[], site: string): Doc {
  const first = b.items[0]!, stay = first.kind === 'stay', many = b.items.length > 1, facts = many ? factLines(b.facts) : itemFacts(b, first), send = 'form:supply_request';
  const photos = (i: PageItem, like = i.photos.length ? null : exampleOf(i.id, i.kind, i.style)): Block[] => [{ t: 'gallery', urls: like ? [site + like.src] : i.photos.filter((u) => u.startsWith('/') || i.photo_from).map((u) => (u.startsWith('/') ? site + u : u)), ...(i.photos.length && i.photo_from ? { credit: `Photos: ${i.photo_from.name}`, go: i.photo_from.url } : {}), alt: like ? EXAMPLE : itemName(b, i), icon: i.kind === 'stay' ? 'building' : i.kind === 'chauffeur' ? 'car' : 'boat', empty: `No photos yet. ${b.name} has not added any.` }, ...(like ? [text(`${exampleNote(b.name)} ${exampleCredit(like)}.`, true)] : [])];
  const price = (i: PageItem): Block[] => { const p = priceOfItem(b, i); return [{ t: 'stats', items: [{ k: p.note, v: p.price }] }]; };
  const rules = (i: PageItem) => (i.details.rules ? text(`House rules: ${i.details.rules}`) : null);
  const by = <T>(of: (i: PageItem) => T): Record<string, T> => Object.fromEntries(b.items.map((i) => [many ? i.id : '', of(i)]));
  return { ...doc(`/find/b/${b.slug}`, b.name, `${styleWord(b.style)} in ${placeText(b.town, b.region)}`,
    ...(many ? [] : photos(first)), { t: 'share', label: 'Share this page', title: b.name, url: `${site}/find/b/${b.slug}` },
    ...(many ? b.items.map((i) => card(itemName(b, i), ...photos(i), ...price(i), i.description ? text(i.description) : null, kv(itemFacts(b, i)), rules(i), { t: 'month', label: `Calendar of ${itemName(b, i)}`, taken: i.taken, note: calendarWords(b, i) }))
      : [...price(first), first.description ? text(first.description) : null]),
    (facts.length > 0 || b.offers.length > 0) && card('The details', kv(facts), b.offers.length ? kv([['What they have', b.offers.map(offerWord).join(', ')]]) : null, b.from_map && !b.claimed ? text(`These facts come from ${factsFrom(b)}.`, true) : null, many ? null : rules(first)),
    card('Who you rent from', kv(hostRows(b)), b.about ? text(b.about) : null, b.direct && b.website ? link('Visit their own website', b.website) : null),
    card('How booking works', { t: 'steps', items: bookingSteps(b) }),
    !b.direct && card(`${b.name} does not take requests on BOOOK yet`, text(`The quickest way is to contact them ${b.website ? 'on their own website' : 'by phone'}. Or send your dates here: a person on our team contacts them for you and writes to you.`), b.website ? link('Go to their website', b.website) : b.phone ? link(`Call ${b.phone}`, `tel:${b.phone}`) : null),
    card(b.direct ? 'Ask for your dates' : 'Or let our team ask', form([
      ...(many ? [f('listing', 'What would you like', 'select', { required: true, value: first.id, options: b.items.map((i) => ({ value: i.id, label: itemName(b, i) })) })] : []),
      f('check_in', stay ? 'Check-in and check-out' : 'Your days', 'range', { required: true, to: 'check_out', days: !stay, by: 'listing', taken: by((i) => i.taken), notes: by((i) => calendarWords(b, i)) }), f('guests', 'People', 'number', { value: '2', min: 1, max: first.capacity && !many ? first.capacity : 500 }),
      f('name', 'Your name', 'text', { required: true, max: 120 }), f('email', 'Email', 'email', { required: true }), f('phone', 'Phone (optional)', 'phone'), f('message', 'Anything they should know (optional)', 'long', { max: 2000 })],
    A(send, b.direct ? 'Ask for these dates' : 'Ask our team', many ? {} : { listing: first.id })),
    text(b.direct ? 'Free to ask. They see your name, email and phone only after they say yes, and you pay them directly.' : 'Free to ask. Our team shares your name, email and phone with them only when they can do your dates, and you pay them directly.', true)),
    near.length > 0 && card('Similar ones nearby', list('', near.map((c): Item => ({ key: c.id, title: c.title, sub: [c.title === c.business ? styleWord(c.style) : c.business, placeText(c.town, c.region), priceText(c.price_cents, c.price_unit) ?? 'Ask for the price'].join(', '), go: c.url ?? `/find/b/${c.slug}` })))),
    !b.claimed && card('Is this your business?', text(`We made this page from public facts. ${b.name} does not manage it yet. Take it over to add photos, prices and your calendar, or ask us to remove it. Both are free.`),
      form([f('email', 'Your work email', 'email', { required: true }), f('role', 'I want to', 'select', { value: 'claim', options: opts(['claim', 'Manage this page'], ['photos', 'Remove my photos'], ['remove', 'Remove this page']) })], A('form:supply_claim', 'Send me the link', { listing: b.slug }))),
    b.from_map && text(CREDIT, true)), ask: { title: priceOfItem(b, first).price, sub: many ? itemName(b, first) : 'Pick your dates', label: 'Ask for dates', form: send } };
}

export const postDoc = (): Doc => doc('/post-a-listing', 'Post your listing for free', 'Rent out a stay, a boat, a jet ski, a car or your chauffeur service. You set the price and the calendar.',
  card('Start', form([f('name', 'Your name or business', 'text', { max: 120 }), f('email', 'Email', 'email', { required: true })], A('form:supply_join', 'Start my listing')), link('I have an account: add a listing', `${MINE}/new`)),
  card('How it works', text('Posting is free, and so is every request you get. The visitor pays you directly.'), text('You get an email for each request and answer yes or no in your account. If you do not answer within a day, we ask a similar listing nearby.'),
    text('Your listing shows on boook.ca and on ajar.rent. It stays one listing with one calendar, so the same day cannot be booked twice.'), text('Cars on this site are rented through our partner CarmaCars.ca. You agree that we send your car to them, and their team contacts you to approve it.')),
  link('Do you want us to run your property for you?', '/list-your-property'));

export interface Claim { name: string; slug: string; town: string | null; region: string; claimed: boolean; removed: boolean; photos: boolean; photos_off: boolean }
export function claimDoc(token: string, b: Claim | null): Doc {
  if (!b || b.claimed || b.removed) return doc(`/claim/${token}`, 'This link has ended', 'If you already manage your page, sign in with your email. If not, open your business page and ask for a new link.', link('Your listings', MINE), link('Find a business page', '/find'));
  return doc(`/claim/${token}`, b.name, `This is the free page for your business in ${placeText(b.town, b.region)}. Take it over to add photos and prices, block the days that are taken, and answer the people who ask for dates. There is no fee.`,
    link('See the page as visitors see it', `/find/b/${b.slug}`),
    b.photos_off && text('The photos of your website are off your page, and we do not take them up again. Your page stays.'),
    // not "claim:...": an app build from before this button sends every other claim button as "open my account"
    acts(A('claim:open', 'This is my business: open my account', { token }), !b.photos_off && A('claim_photos', 'Remove my photos', { token }, { tone: 'quiet', confirm: b.photos ? 'The photos on your page are loaded from your own website. They go off at once and your page stays.' : 'We show no photos of your website now, and never will. Your page stays.' }),
      A('claim:remove', 'Remove my business', { token }, { tone: 'quiet', confirm: 'The page goes off at once and we do not write to you again.' })));
}

const ANSWER: Record<string, string> = { yes: 'You said yes', no: 'You said no', late: 'No answer in time', taken: 'Someone else took it' };
export function mineDoc(m: { businesses: MyBusiness[]; requests: MyRequest[] }): Doc {
  const open = m.requests.filter((r) => r.open), line = (r: MyRequest) => `${r.number}: ${days(r.from, r.to)}${r.guests ? `, ${r.guests} ${r.guests === 1 ? 'person' : 'people'}` : ''}`;
  const ask = (r: MyRequest): Item => ({ key: r.ask_id, title: r.item, sub: [line(r), r.message].filter(Boolean).join('\n'), badges: [badge('to answer', 'gold')],
    acts: [A('answer', 'Yes, we can do it', { ask: r.ask_id, yes: true }, { confirm: 'You see their name, phone and email, and they see your business name. You agree on payment with them directly.', fields: [f('note', 'A note to them (optional)', 'long', { max: 1000 })] }),
      A('answer', 'No, not these dates', { ask: r.ask_id, yes: false }, { tone: 'quiet', fields: [f('note', 'A note to them (optional)', 'long', { max: 1000 })] })] });
  const past = (r: MyRequest): Item => ({ key: r.ask_id, title: r.item, sub: [`${line(r)}. ${ANSWER[r.answer ?? ''] ?? 'Closed'}.`, r.contact ? [r.contact.name, r.contact.email, r.contact.phone].filter(Boolean).join(', ') : null].filter(Boolean).join('\n') });
  return doc(MINE, 'Your listings', undefined,
    open.length > 0 && warnCard(`Requests to answer (${open.length})`, list('', open.map(ask))),
    (m.requests.length > open.length || !open.length) && card('Requests', list('No requests yet. We email you the moment someone asks for dates.', m.requests.filter((r) => !r.open).map(past))),
    link('Add a listing', `${MINE}/new`),
    ...m.businesses.map((b) => card(b.name, text(placeText(b.town, b.region), true),
      list('No listing here yet.', b.items.map((i): Item => ({ key: i.id, title: i.title, sub: [statusWord(i.status, i.kind, i.partner), priceText(i.price_cents, i.price_unit) ?? 'No price yet'].filter(Boolean).join(', ') + (i.complete ? `\n${completeWords(i.complete, i.kind)}.` : ''), go: `${MINE}/${i.id}` }))),
      b.status === 'listed' && b.items.some((i) => i.status === 'live' && i.kind !== 'car') ? link('See your page', `/find/b/${b.slug}`) : null,
      acts(A('business_save', 'Change name, website and description', { id: b.id }, { tone: 'quiet', fields: [f('name', 'Name', 'text', { required: true, max: 160, value: b.name }), f('website', 'Website (optional)', 'url', { value: b.website ?? '' }), f('about', 'About you or the business', 'long', { max: 4000, value: b.about ?? '' })] })))));
}

const listingFields = (i?: Mine): Field[] => [f('title', 'Title', 'text', { required: true, min: 5, max: 160, value: i?.title ?? '' }), f('description', 'Describe it', 'long', { max: 4000, value: i?.description ?? '' }),
  f('price', 'Price in dollars (optional)', 'text', { value: i?.price_cents ? String(i.price_cents / 100) : '' }), f('price_unit', 'The price is for', 'select', { value: i?.price_unit ?? '', options: UNITS.map((u) => ({ value: u, label: u === 'hour' ? 'an hour' : `a ${u}` })) }),
  f('capacity', 'Most people (optional)', 'number', { min: 1, max: 500, value: i?.capacity ? String(i.capacity) : '' }), f('single', 'There is one of this. When you say yes to a request, those days close by themselves.', 'switch', { value: i?.single ?? true })];

/** Times, shortest booking, season and rules: not for a car, which has no page here. */
const detailFields = (i: Mine): Field[] => {
  const v = detailValues(i.details), pick = (name: string, label: string, value: string, of: Array<[string, string]>) => f(name, label, 'select', { value, options: opts(...of) });
  return i.kind === 'car' ? [] : [...(i.kind === 'stay' ? [pick('checkin', 'Check-in from', v.checkin, timeChoices(v.checkin)), pick('checkout', 'Check-out by', v.checkout, timeChoices(v.checkout))] : []),
    pick('season_from', 'Season: first month (all year is January to December)', v.season_from, monthChoices()), pick('season_to', 'Season: last month', v.season_to, monthChoices()),
    f('min', minWords(i.kind), 'number', { value: v.min, min: 1, max: i.kind === 'stay' ? 365 : 72 }), f('rules', 'House rules (optional)', 'long', { max: 2000, value: v.rules })];
};
export function newDoc(mine: MyBusiness[]): Doc {
  return doc(`${MINE}/new`, 'Add a listing', 'It is free. We check each new listing, usually within a day, and email you when it is on the site. You add photos on the next page.', form([
    f('kind', 'What is it', 'select', { required: true, options: opts(['stay', 'A place to stay'], ['boat', 'A boat'], ['jet_ski', 'A jet ski'], ['chauffeur', 'A chauffeur service'], ['car', 'A car']) }),
    ...(mine.length ? [f('business_id', 'Add it to', 'select', { value: mine[0]!.id, options: [...mine.map((b) => ({ value: b.id, label: b.name })), { value: '', label: 'A new name or place (fill in below)' }] })] : []),
    f('business', `Business name, or your first name${mine.length ? ' (only for a new one)' : ''}`, 'text', { required: !mine.length, max: 160 }), f('town', `Town${mine.length ? ' (only for a new one)' : ''}`, 'text', { required: !mine.length, max: 80 }),
    f('region', 'Province', 'select', { value: 'ON', options: Object.entries(REGIONS).map(([value, label]) => ({ value, label })) }), f('website', 'Website (optional)', 'url'), ...listingFields(),
    f('share_ok', `Only for a car: ${CAR_AGREE}`, 'switch')], A('item_save', 'Add the listing')));
}

export function editDoc(i: Mine): Doc {
  return doc(`${MINE}/${i.id}`, i.title, statusWord(i.status, i.kind, i.partner),
    !!i.complete && card(`${completeWords(i.complete, i.kind)}.`, i.complete.missing.length > 1 ? text(`Also: ${i.complete.missing.slice(1).map((k) => needWord(k, i.kind)).join(', ')}.`) : null, i.complete.missing.includes('about') ? link('Write about yourself or the business', MINE) : null),
    card(`Photos (${i.photos.length} of 20)`, pictures(i.photos.map((p) => p.id), 'Photo'), i.site_photos?.length ? text(`Your page shows ${i.site_photos.length} photo${i.site_photos.length === 1 ? '' : 's'} from your own website. They stop when you add your first photo here.`) : null,
      i.site_photos?.length ? acts(A('site_photos_off', 'Remove my website\'s photos', { id: i.id }, { tone: 'quiet', confirm: 'They go off your page at once.' })) : null, i.photos.length < 20 ? form([], A('upload:supply', 'Add photos', { id: i.id })) : null,
      i.photos.length ? acts(...i.photos.map((p, n) => A('photo_drop', `Remove photo ${n + 1}`, { photo: p.id }, { tone: 'quiet', confirm: `Remove photo ${n + 1}?` }))) : null),
    card('Details', form([...listingFields(i), ...detailFields(i)], A('item_save', 'Save', { id: i.id }))),
    card('Days that are taken', list('No day is taken.', i.holds.map((h) => ({ key: h.id, title: days(h.from, h.to), ...(h.booked ? { sub: 'Booked here' } : { acts: [A('days_free', 'Open these days again', { hold: h.id }, { tone: 'quiet' })] }) }))),
      form([f('from', 'Your calendar', 'range', { required: true, to: 'to', days: true, taken: { '': i.holds.map((h) => [h.from, addNights(h.to, 1)] as [string, string]) } })], A('days_block', 'Close these days', { id: i.id }))),
    acts(i.status === 'live' && i.kind !== 'car' && A('item_state', 'Hide it for now', { id: i.id, what: 'hide' }, { tone: 'quiet' }), i.status === 'hidden' && A('item_state', 'Put it back on the site', { id: i.id, what: 'show' }),
      A('item_state', 'Remove this listing', { id: i.id, what: 'remove' }, { tone: 'quiet', confirm: 'It goes off the site and off your list.' })));
}
