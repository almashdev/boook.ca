import { stop } from '@almash/kit/time';
import { clock12, day } from '../../src/lib/dates.ts';
import { dayClock as when } from '../../src/lib/clock.ts';
import { markTogether } from '@almash/kit/email';
import { signMailWords, type SignMailCode } from '@almash/kit/sign-docs';
import { callTime, callWhen } from '../../src/lib/call-times.ts';
import { layout, plain, type Block, type Ctx } from './theme.ts';

// Every email BOOOK sends, by code (emails/catalogue.json lists when each goes out). Data in, subject + html + text out.
export type Category = 'transactional' | 'marketing' | 'staff';
export interface Mail { subject: string; html: string; text: string; category: Category }
export interface StayData { name?: string | null; number: string; listing: string; checkIn: string; checkOut: string; guests: number; estimate?: string | null; token: string; reply?: string | null; inTime?: string | null; outTime?: string | null }
export interface EnquiryData { name?: string | null; about?: string | null }
/** An owner or partner application; `callUrl`: pick a time for a call, while booked calls are on (0283). */
export interface ApplyData { name?: string | null; callUrl?: string | null }
/** A call booked from our weekly hours (0283). `phone`: the end of the number we call. */
export interface CallMail { name?: string | null; at: string; minutes: number; phone?: string | null; byUs?: boolean; note?: string | null; url: string }
export interface PrizeData { name?: string | null; prize: string; code: string; expires: string }
export interface StaffData { number?: string | null; listing?: string | null; checkIn?: string | null; checkOut?: string | null; guests?: number | null; source?: string | null; url: string; clashes?: string[] }

export interface StayMail { name?: string | null; number: string; listing: string; checkIn: string; checkOut: string; guests: number; total?: string | null; url: string; amount?: string | null;
  lines?: Array<[string, string]>; expires?: string | null; message?: string | null; deposit?: string | null; address?: string | null; accessCode?: string | null; accessNotes?: string | null; time?: string | null; reason?: string | null; credit?: string | null; how?: string | null;
  /** the check-in and check-out times, beside their days */ inTime?: string | null; outTime?: string | null; /** a deposit hold stands on the card now */ held?: boolean; answerBy?: string | null }
export interface LinkData { name?: string | null; url: string }
/** A notice kept in the person's account and emailed: the title and body are written where the moment happens. */
export interface NoticeData { name?: string | null; title: string; body: string; url?: string | null; facts?: Array<[string, string]>; note?: string | null; reason?: string | null; page?: string | null }
export interface PartnerLinks { name?: string | null; portal: string; link: string }
export interface ChatMail { name?: string | null; body?: string; page?: string | null; lines?: Array<[string, string]> }
export interface DatesOpenMail { listing: string; location: string; checkIn: string; checkOut: string; url: string; stopUrl: string }
/** A holiday greeting (REQ-132): the words of the kit's greetingWords and our mailing address. */
export interface GreetingMail { subject: string; hello: string; message: string; points: string | null; code: { code: string; saves: string; until: string } | null; address: string;
  /** A property owner, a partner or a business on our pages: the words of the day, and no offer. */ partner?: boolean }
/** A marketing email as app.campaign_body gives it, to one person. */
export interface CampaignMail { name?: string | null; subject: string; heading: string; body: string; button_label?: string | null; button_path?: string | null; address: string; places: Array<{ title: string; location: string; path: string; price: string }> }
/** `file`: the address of the .ics for a mail app that does not show the one in the email. */
export interface InviteMail { name?: string | null; mode: 'new' | 'changed' | 'cancelled'; summary: string; starts: string; ends: string; place?: string | null; note?: string | null; url: string; file: string }
export interface StaffNote { title: string; line: string; url: string }
export interface AdminDigestData { name?: string | null; items: Array<{ line: string; more: number }>; count: number; url: string }
/** One person's day (0148): each part has a title, its count and up to five lines. */
export interface StaffDaily { name?: string | null; day: string; parts: Array<{ title: string; url: string; count: number; items: Array<[string, string]> }> }
export interface DigestData { name?: string | null; weekly: boolean; items: Array<[string, string]> }

/** A request to a local business (REQ-119). `name` is who the email is to: the visitor, or the business. */
export interface SupplyMail { name?: string | null; number: string; item: string; business?: string; from: string; to: string; guests?: number | null; message?: string | null; note?: string | null; url?: string; seenUrl?: string | null; address?: string }
/** `photosUrl`: set when the page shows photos of the business's own website. */
/** The emails of a claim (platform REQ-112). `by`: the person who has the page now, masked. */
export interface ClaimMailData { name?: string | null; business: string; place?: string | null; url: string; proven?: boolean; last?: boolean; by?: string | null }
export interface SupplyInvite { name: string; page: string; url: string; photosUrl?: string | null; seenUrl: string | null; address: string }

const hi = (name?: string | null) => (name?.trim() ? `Hi ${name.trim().split(/\s+/)[0]},` : 'Hello,');
/** The days with their times, so that a day is never counted wrong: "Jan 3, 2027, from 4:00 p.m.". */
const inOut = (d: { checkIn: string; checkOut: string; inTime?: string | null; outTime?: string | null }): Array<[string, string]> => [['Check-in', `${day(d.checkIn)}${d.inTime ? `, from ${clock12(d.inTime)}` : ''}`], ['Check-out', `${day(d.checkOut)}${d.outTime ? `, by ${clock12(d.outTime)}` : ''}`]];
const stayFacts = (d: StayData): Array<[string, string]> => [['Request', d.number], ['Place', d.listing], ...inOut(d), ['Guests', String(d.guests)],
  ...(d.estimate ? [['Estimate', `${d.estimate} before taxes and fees`] as [string, string]] : [])];
const WHY_GUEST = 'You are getting this email because you sent a stay request on boook.ca.';
const WHY_FORM = 'You are getting this email because you sent a form on boook.ca.';
const WHY_STAFF = 'You are getting this email because your role at BOOOK answers requests.';
const WHY_CALL = 'You are getting this email because you asked BOOOK about your property or our partner programme, and we talk about it by phone.';
const callRows = (d: CallMail): Array<[string, string]> => [['When', `${callWhen(d.at)}, Toronto time`], ['How long', `About ${d.minutes} minutes`], ...(d.phone ? [['We call', `The number that ends in ${d.phone}`] as [string, string]] : [])];
const WHY_ADMIN = 'You are getting this email because you are a BOOOK Admin.';

const WHY_ACCOUNT = 'You are getting this email because it is about the safety of your BOOOK account.';
const WHY_STAY = 'You are getting this email because you have a stay with BOOOK.';
const stayRows = (d: StayMail): Array<[string, string]> => [['Stay', d.number], ['Place', d.listing], ...inOut(d), ['Guests', String(d.guests)]];
const at = (d: StayMail) => (d.time ? clock12(d.time) : null);
const go = (d: { url: string }, c: Ctx, label: string) => ({ label, href: `${c.origin}${d.url}` });

const supplyRows = (d: SupplyMail): Array<[string, string]> => [['Request', d.number], ['For', d.item], ...(d.business ? [['Business', d.business] as [string, string]] : []), ['From', day(d.from)], ['To', day(d.to)], ...(d.guests ? [['People', String(d.guests)] as [string, string]] : [])];
const seenAt = (u: string | null) => (u ? `We found this address on your website: ${u}.` : 'We found this address on your website.');
const photosLink = (u: string | null | undefined, c: Ctx) => (u ? { link: { text: 'The photos on your page come from your own website.', label: 'Remove my photos', href: `${c.origin}${u}` } } : {});
const WHY_CLAIM = 'You are getting this email because someone asked for this link on boook.ca with your address.';
/** The other ways out of a claim, on every email of one. */
const claimOut = (d: { url: string }, c: Ctx) => ({ link: { text: 'Do you not want to be on this site?', label: 'Remove my business', href: `${c.origin}${d.url}?do=remove` }, stop: { label: 'I did not ask for this', href: `${c.origin}${d.url}?stop=1` } });
const WHY_REQUEST = 'You are getting this email because you sent a request on boook.ca.';
const WHY_LISTING = 'You are getting this email because you have a listing on boook.ca.';

/** A document to sign (REQ-112): the words come from the kit; url is the whole address, made by the server. */
const signMail = (code: SignMailCode): Builder<Record<string, string>> => (d) => {
  const m = signMailWords(code, d), staff = code === 'staff_document_signed';
  return { subject: m.subject, category: staff ? 'staff' : 'transactional', block: { heading: m.heading, lines: [...m.paragraphs, ...(m.note ? [m.note] : [])], facts: m.rows, ...(m.button ? { button: { label: m.button.label, href: m.button.url } } : {}),
    why: staff ? 'You are getting this email because you sent this document to be signed.' : 'You are getting this email because BOOOK sent you a document to sign.' } };
};

type Builder<T> = (d: T, c: Ctx) => { subject: string; category: Category; block: Block };
const WHY_OWNER = 'You are getting this email because you have an owner account with BOOOK.';
const WHY_CHAT = 'You are getting this email because you wrote to us in the chat on boook.ca and gave this address.';
const WHY_PARTNER = 'You are getting this email because you are a BOOOK referral partner.';
const WHY_REWARDS = 'You are getting this email because you are a member of BOOOK Rewards through your stays with us.';
/** One notice email: the moment's own words, its facts, and the button to the page in the account. */
const notice = (label: string, why: string, fallback = '/owner') => ((d, c) => ({ subject: d.title, category: 'transactional', block: {
  heading: d.title, lines: [hi(d.name), d.body], quote: d.note ?? d.reason ?? null, facts: d.facts, button: { label, href: `${c.origin}${d.url ?? fallback}` }, why } })) as Builder<NoticeData>;
// a partner's page opens with their own private link, which only their welcome email holds
const WHY_BILL = 'You are getting this email because you have an invoice or a gift card order with BOOOK.';
const WHY_GIFT = 'You are getting this email because a BOOOK gift card was bought for you or by you.';
const partnerNotice = ((d, c) => { const m = notice('See the programme', WHY_PARTNER, '/partners')(d, c); return { ...m, block: { ...m.block, lines: [...m.block.lines, 'See it on your partner page: open it with the button in your welcome email. Lost it? Reply to this email and we send it again.'] } }; }) as Builder<NoticeData>;
const mine = (d: StayData, c: Ctx) => ({ label: 'See my request', href: `${c.origin}/my-request/${d.token}` });

/** The end of the day and the week (0286): the shape of the morning email. */
const round = (kind: 'evening' | 'weekly'): Builder<StaffDaily> => (d, c) => ({ subject: kind === 'evening' ? `Your day at BOOOK is done: ${day(d.day)}` : `Your week at BOOOK: ${day(d.day)}`, category: 'staff', block: {
  heading: kind === 'evening' ? 'The day is done' : 'Your week', lines: [hi(d.name), ...d.parts.map((p) => `${p.title} (${p.count}): ${p.items.map(([t]) => t).join('; ')}${p.count > p.items.length ? `; and ${p.count - p.items.length} more` : ''}.`), 'You can switch this email off on the My day page.'],
  button: { label: 'Open my day', href: `${c.origin}/staff/daily` }, why: 'You are getting this email because you work with BOOOK.' } });
/** A calendar invite (0286), its change or its cancellation. The .ics file is attached; the link gives the same event. */
const invite = (staff: boolean): Builder<InviteMail> => (d, c) => {
  const what = d.summary.replace(/^BOOOK /, ''), name = what.charAt(0).toUpperCase() + what.slice(1), gone = d.mode === 'cancelled';
  return { subject: `${gone ? 'Cancelled' : d.mode === 'changed' ? 'Changed' : 'Invite'}: ${name}`.slice(0, 90), category: staff ? 'staff' : 'transactional', block: {
    heading: gone ? 'This is cancelled' : d.mode === 'changed' ? 'The time or the place changed' : 'Put it in your calendar',
    lines: [hi(d.name), gone ? 'Your calendar takes it out by itself. Is it still there? Then delete it.' : d.mode === 'changed' ? 'Your calendar takes the change over by itself.' : 'Open the invite in this email and it stands in your calendar. If something changes, your calendar follows.', ...(d.note ? [d.note] : [])],
    facts: [['What', name], ['From', when(d.starts)], ['To', when(d.ends)], ...(d.place ? [['Where', d.place] as [string, string]] : [])], ...(gone ? {} : { button: { label: staff ? 'Open it' : 'Open my stay', href: `${c.origin}${d.url}` }, link: { text: 'Does your email app not show the invite?', label: 'Add it to my calendar', href: `${c.origin}${d.file}` } }),
    why: staff ? 'You are getting this email because you work with BOOOK.' : WHY_STAY } };
};
const WHY_YES = (address: string) => `You are getting this email because you agreed to emails from BOOOK. BOOOK, ${address.replace(/\.$/, '')}.`;

export const TEMPLATES = {
  stay_request_received: ((d, c) => ({ subject: `We have your stay request ${d.number}`, category: 'transactional', block: {
    heading: 'We have your stay request', lines: [hi(d.name), `Thanks for asking about ${d.listing}. We are checking the calendar now.${c.replyPromise ? ` ${c.replyPromise}.` : ''}`, 'Nothing is charged at this step. We confirm the dates and the total in writing first.'],
    facts: stayFacts(d), button: mine(d, c), why: WHY_GUEST } })) as Builder<StayData>,
  stay_request_needs_info: ((d, c) => ({ subject: `One question about your stay request ${d.number}`, category: 'transactional', block: {
    heading: 'We need one more thing', lines: [hi(d.name), `To finish your request for ${d.listing}, please reply to this email with the answer.`], quote: d.reply, facts: stayFacts(d), button: mine(d, c), why: WHY_GUEST } })) as Builder<StayData>,
  stay_request_confirmed: ((d, c) => ({ subject: `Your dates are confirmed: ${d.number}`, category: 'transactional', block: {
    heading: 'Your dates are confirmed', lines: [hi(d.name), `Good news: ${d.listing} is yours for these dates. We will email the next steps for payment and check-in.`], quote: d.reply, facts: stayFacts(d), button: mine(d, c), why: WHY_GUEST } })) as Builder<StayData>,
  stay_request_declined: ((d, c) => ({ subject: `About your stay request ${d.number}`, category: 'transactional', block: {
    heading: 'These dates are taken', lines: [hi(d.name), `${d.listing} is booked for some of the nights you asked for. Reply with other dates, or browse similar places and we will match you.`], quote: d.reply, facts: stayFacts(d),
    button: { label: 'Browse places', href: `${c.origin}/book` }, why: WHY_GUEST } })) as Builder<StayData>,
  stay_request_cancelled: ((d, c) => ({ subject: `Your stay request ${d.number} is cancelled`, category: 'transactional', block: {
    heading: 'Your request is cancelled', lines: [hi(d.name), `Your request for ${d.listing} is cancelled. Nothing was charged. You are welcome back any time.`], quote: d.reply, facts: stayFacts(d),
    button: { label: 'Browse places', href: `${c.origin}/book` }, why: WHY_GUEST } })) as Builder<StayData>,
  enquiry_received: ((d, c) => ({ subject: 'We have your message', category: 'transactional', block: {
    heading: 'We have your message', lines: [hi(d.name), `Thanks for writing to BOOOK${d.about ? ` about ${d.about}` : ''}. A person on our team reads every message.${c.replyPromise ? ` ${c.replyPromise}.` : ''}`],
    button: { label: 'See everything you can book', href: `${c.origin}/book` }, why: WHY_FORM } })) as Builder<EnquiryData>,
  prize_code: ((d, c) => ({ subject: `Your BOOOK prize: ${d.prize}`, category: 'transactional', block: {
    heading: 'Your prize is saved', lines: [hi(d.name), `You won ${d.prize}. Add the code to your stay request message, or tell us on the phone, and we apply it to your offer.`],
    facts: [['Code', d.code], ['Valid until', day(d.expires)]], button: { label: 'Pick a place', href: `${c.origin}/book` }, why: 'You are getting this email because you claimed a prize on boook.ca.' } })) as Builder<PrizeData>,
  stay_offer_sent: ((d, c) => ({ subject: `Your offer for ${d.listing}: ${d.total}`, category: 'transactional', block: {
    heading: 'Your offer is ready', lines: [hi(d.name), `Here is the price for your stay at ${d.listing}. To confirm it, read the stay agreement, sign it and pay on one page.${d.expires ? ` The offer is open until ${stop(when(d.expires))}` : ''}`],
    quote: d.message, facts: [...stayRows(d), ...(d.lines ?? []), ['Total', d.total ?? ''], ...(d.deposit ? [['Damage deposit (a hold, not a charge)', d.deposit] as [string, string]] : [])], button: go(d, c, 'See the offer, sign and pay'), why: WHY_GUEST } })) as Builder<StayMail>,
  stay_offer_reminder: ((d, c) => ({ subject: `Your offer for ${d.listing} ends soon`, category: 'transactional', block: {
    heading: 'Your offer ends soon', lines: [hi(d.name), `Your offer for ${d.listing} is open until ${d.expires ? stop(when(d.expires)) : 'its end time.'} Sign and pay before then to keep your dates and your price. Reply to this email with any question.`],
    facts: [...stayRows(d), ['Total', d.total ?? '']], button: go(d, c, 'See the offer, sign and pay'), why: WHY_GUEST } })) as Builder<StayMail>,
  stay_agreement_signed: ((d, c) => ({ subject: `You signed the agreement for ${d.number}`, category: 'transactional', block: {
    heading: 'Your agreement is signed', lines: [hi(d.name), `Thank you. Your copy of the stay agreement and the house rules for ${d.listing} is kept in your account. Payment confirms the stay.`],
    facts: stayRows(d), button: go(d, c, 'Pay to confirm the stay'), why: WHY_STAY } })) as Builder<StayMail>,
  stay_confirmed: ((d, c) => ({ subject: `Your stay is confirmed: ${d.number}`, category: 'transactional', block: {
    heading: 'Your stay is confirmed', lines: [hi(d.name), `${d.listing} is yours. The address and how to get in arrive by email before check-in, and they are in your account from then on.`],
    facts: [...stayRows(d), ...(d.amount ? [['Paid', d.amount] as [string, string]] : [])], button: go(d, c, 'See my stay'), why: WHY_STAY } })) as Builder<StayMail>,
  payment_receipt: ((d, c) => ({ subject: `Receipt for ${d.amount}: ${d.number}`, category: 'transactional', block: {
    heading: 'We received your payment', lines: [hi(d.name), `Thank you. We received ${d.amount} for your stay at ${d.listing}.`], facts: [...stayRows(d), ['Received', d.amount ?? ''], ...(d.how ? [['How it came in', d.how] as [string, string]] : [])], button: go(d, c, 'See the receipt'), why: WHY_STAY } })) as Builder<StayMail>,
  payment_failed: ((d, c) => ({ subject: `Your payment did not go through: ${d.number}`, category: 'transactional', block: {
    heading: 'Your payment did not go through', lines: [hi(d.name), `Your card was not charged for ${d.listing}. Please try again with the same or another card. Your dates are held while the offer is open.`], facts: stayRows(d), button: go(d, c, 'Try the payment again'), why: WHY_STAY } })) as Builder<StayMail>,
  payment_reminder: ((d, c) => ({ subject: `Pay to confirm your stay: ${d.number}`, category: 'transactional', block: {
    heading: 'One step left to confirm your stay', lines: [hi(d.name), `You signed the agreement for ${d.listing}, and the payment is still open. Pay to confirm your stay. Your dates are held while the offer is open.`], facts: stayRows(d), button: go(d, c, 'Pay to confirm the stay'), why: WHY_STAY } })) as Builder<StayMail>,
  balance_overdue: ((d, c) => ({ subject: `${d.amount} is still open on your stay: ${d.number}`, category: 'transactional', block: {
    heading: 'A balance is open on your stay', lines: [hi(d.name), `Your stay at ${d.listing} has ${d.amount} left to pay. Pay it on your stay's payment page. If you have already sent it by e-Transfer, reply to this email and we will look for it.`], facts: [...stayRows(d), ['Left to pay', d.amount ?? '']], button: go(d, c, 'Pay the balance'), why: WHY_STAY } })) as Builder<StayMail>,
  check_in_details: ((d, c) => ({ subject: `How to get in: ${d.listing}`, category: 'transactional', block: {
    heading: 'Your check-in details', lines: [hi(d.name), `Here is everything you need to arrive at ${d.listing}. Check-in is from ${at(d) ?? 'the time in your offer'}. Please keep these details to the guests on your stay.`],
    facts: [...stayRows(d), ...(d.address ? [['Address', d.address] as [string, string]] : []), ...(d.accessCode ? [['Access code', d.accessCode] as [string, string]] : []), ...(d.accessNotes ? [['Getting in', d.accessNotes] as [string, string]] : [])],
    button: go(d, c, 'Open my stay'), why: WHY_STAY } })) as Builder<StayMail>,
  check_in_soon: ((d, c) => ({ subject: `Your stay starts soon: ${d.listing}`, category: 'transactional', block: {
    heading: 'See you soon', lines: [hi(d.name), `Your stay at ${d.listing} starts on ${day(d.checkIn)}, from ${at(d) ?? 'the check-in time'}. Your check-in details are in your account.`], facts: stayRows(d), button: go(d, c, 'Open my stay'), why: WHY_STAY } })) as Builder<StayMail>,
  check_out_due: ((d, c) => ({ subject: `Check-out today: ${d.listing}`, category: 'transactional', block: {
    heading: 'Check-out is today', lines: [hi(d.name), `We hope you enjoyed ${d.listing}. Check-out is by ${at(d) ?? 'the check-out time'} today. Leave the keys as you found them and close the door behind you.`], facts: stayRows(d), button: go(d, c, 'Open my stay'), why: WHY_STAY } })) as Builder<StayMail>,
  stay_cancelled_by_us: ((d, c) => ({ subject: `We had to cancel your stay ${d.number}`, category: 'transactional', block: {
    heading: 'We are sorry: we had to cancel your stay', lines: [hi(d.name), `We cannot host your stay at ${d.listing} on these dates.${d.amount ? ` Everything you paid, ${d.amount}, is being refunded to your card.` : ''} Reply to this email and we will find you another place.`],
    quote: d.reason, facts: stayRows(d), button: { label: 'Browse places', href: `${c.origin}/book` }, why: WHY_STAY } })) as Builder<StayMail>,
  stay_cancelled_paid: ((d, c) => ({ subject: `Your stay ${d.number} is cancelled`, category: 'transactional', block: {
    heading: 'Your stay is cancelled', lines: [hi(d.name), `Your stay at ${d.listing} is cancelled.${d.amount ? ` By the cancellation rule in your agreement, ${d.amount} is being refunded to you.` : ''}`], facts: stayRows(d),
    button: { label: 'Browse places', href: `${c.origin}/book` }, why: WHY_STAY } })) as Builder<StayMail>,
  refund_issued: ((d, c) => ({ subject: `A refund of ${d.amount} is on its way`, category: 'transactional', block: {
    heading: 'Your refund is on its way', lines: [hi(d.name), `We refunded ${d.amount} for stay ${d.number}. Card refunds take 5 to 10 business days to show.`], quote: d.reason, facts: stayRows(d), button: go(d, c, 'See my stay'), why: WHY_STAY } })) as Builder<StayMail>,
  deposit_declined: ((d, c) => ({ subject: `Action needed before check-in: ${d.number}`, category: 'transactional', block: {
    heading: 'Your card refused the damage deposit hold', lines: [hi(d.name), `Before check-in we place a hold of ${d.amount} on your card. It is not a charge. Your card refused it, often because of the card's limit. Open your stay to try the same card again or to use another one. It takes a minute. Reply to this email if you need help.`], facts: stayRows(d), button: go(d, c, 'Place the hold'), why: WHY_STAY } })) as Builder<StayMail>,
  deposit_released: ((d, c) => ({ subject: `Your damage deposit hold is released: ${d.number}`, category: 'transactional', block: {
    heading: 'Your deposit hold is released', lines: [hi(d.name), `Thank you for staying at ${d.listing}. The hold of ${d.amount} on your card is released. Your bank may take a few days to show it.`], facts: stayRows(d), button: go(d, c, 'See my stay'), why: WHY_STAY } })) as Builder<StayMail>,
  deposit_charge: ((d, c) => ({ subject: `A charge from your damage deposit: ${d.number}`, category: 'transactional', block: {
    heading: 'We kept part of your deposit hold', lines: [hi(d.name), `After your stay at ${d.listing} our team checked the place. We have taken ${d.amount} from the damage deposit hold on your card for the reason below. The rest of the hold is released; your bank may take a few days to show it.`, 'If you have a question about this charge, reply to this email.'],
    quote: d.reason, facts: [...stayRows(d), ['Charged', d.amount ?? '']], button: go(d, c, 'See my stay'), why: WHY_STAY } })) as Builder<StayMail>,
  late_check_out_notice: ((d, c) => ({ subject: `Check-out time has passed: ${d.listing}`, category: 'transactional', block: {
    heading: 'Check-out time has passed', lines: [hi(d.name), `Check-out at ${d.listing} was at ${at(d) ?? 'the time in your agreement'}. Our cleaning team is on the way to get the place ready for the next guests. Please leave as soon as you can, or reply to this email if something is wrong.`,
      ...(d.amount ? [`A late check-out fee of ${d.amount} applies if you stay longer, as set out in your agreement.`] : [])], facts: stayRows(d), button: go(d, c, 'Open my stay'), why: WHY_STAY } })) as Builder<StayMail>,
  late_check_out_fee: ((d, c) => ({ subject: `Late check-out fee: ${d.number}`, category: 'transactional', block: {
    heading: 'A late check-out fee is proposed', lines: [hi(d.name), `You were still at ${d.listing} well after check-out, so we propose a late check-out fee of ${d.amount}. Nothing is taken yet. Read it on your stay page and answer there${d.answerBy ? ` until ${stop(when(d.answerBy))}` : '.'}`,
      d.held ? 'If the fee stands, it comes out of the damage deposit hold on your card.' : 'If the fee stands, we send you a request to pay it. There is no deposit hold on your card.'],
    facts: [...stayRows(d), ['Fee', d.amount ?? '']], button: go(d, c, 'Read it and answer'), why: WHY_STAY } })) as Builder<StayMail>,
  guest_id_needed: ((d, c) => ({ subject: `Send your photo ID before check-in: ${d.number}`, category: 'transactional', block: {
    heading: 'One step before check-in', lines: [hi(d.name), `Before we send the address and how to get in to ${d.listing}, we check the photo ID of the guest who booked. It takes a minute: open your stay and add a photo of your driver's licence, passport or other government ID.`, 'We delete ID photos after your stay.'],
    facts: stayRows(d), button: go(d, c, 'Add my ID'), why: WHY_STAY } })) as Builder<StayMail>,
  guest_id_refused: ((d, c) => ({ subject: `Please send your ID again: ${d.number}`, category: 'transactional', block: {
    heading: 'We could not accept your ID', lines: [hi(d.name), `We could not accept the ID you sent for your stay at ${d.listing} yet. This is what to do. The address and how to get in open once it is approved.`],
    quote: d.reason, facts: stayRows(d), button: go(d, c, 'Send my ID again'), why: WHY_STAY } })) as Builder<StayMail>,
  account_sign_in: ((d, c) => ({ subject: 'Your BOOOK sign-in link', category: 'transactional', block: {
    heading: 'Sign in to BOOOK', lines: [hi(d.name), 'Use the button to open your stays. The link works once and for 30 minutes. If you did not ask for it, ignore this email.'], button: { label: 'Sign in', href: `${c.origin}${d.url}` },
    why: 'You are getting this email because someone asked to sign in to BOOOK with this address.' } })) as Builder<LinkData>,
  account_email_old: ((d, c) => ({ subject: 'Confirm the change of your BOOOK sign-in email', category: 'transactional', block: {
    heading: 'Change your sign-in email?', lines: [hi(d.name), 'You asked to sign in to BOOOK with another email address. Press the button to say yes from this address. We sent a link to the new address too, and nothing changes before both are confirmed. The links work for one day.', 'If you did not ask for this, do nothing and reply to this email.'], button: { label: 'Yes, it was me', href: `${c.origin}${d.url}` },
    why: 'You are getting this email because someone asked to change the sign-in email of your BOOOK account.' } })) as Builder<LinkData>,
  account_email_new: ((d, c) => ({ subject: 'Confirm your new BOOOK sign-in email', category: 'transactional', block: {
    heading: 'Is this your address?', lines: [hi(d.name), 'You asked to sign in to BOOOK with this email address. Press the button to confirm it. We sent a link to the address you have now too, and nothing changes before both are confirmed. The links work for one day.', 'If you did not ask for this, ignore this email.'], button: { label: 'Confirm this address', href: `${c.origin}${d.url}` },
    why: 'You are getting this email because someone asked to sign in to BOOOK with this address.' } })) as Builder<LinkData>,
  stay_moved: ((d, c) => ({ subject: `Your stay ${d.number} has moved to ${d.listing}`, category: 'transactional', block: {
    heading: 'Your stay has moved to another place', lines: [hi(d.name), `We are sorry for the change. Your stay is now at ${d.listing}, on the same dates and for the same price. The reason is below.`, 'If the new place does not work for you, reply to this email and we will cancel with a full refund.'],
    quote: d.reason, facts: stayRows(d), button: go(d, c, 'See my stay'), why: WHY_STAY } })) as Builder<StayMail>,
  stay_price_changed: ((d, c) => ({ subject: d.amount ? `${d.amount} is left to pay: the price of ${d.number} changed` : `The price of your stay ${d.number} changed`, category: 'transactional', block: {
    heading: 'The price of your stay changed', lines: [hi(d.name), `The new total for your stay at ${d.listing} is ${d.total}. What changed is below. Nothing else in your price changed.`,
      d.amount ? `${d.amount} is left to pay. Pay it with the button.` : d.credit ? `You paid more than the new total, so ${d.credit} comes back to you. A person on our team checks it and sends it, and we email you then.` : 'There is nothing to pay.'],
    quote: d.message, facts: [...stayRows(d), ...(d.lines ?? []), ['New total', d.total ?? ''], ...(d.amount ? [['Left to pay', d.amount] as [string, string]] : [])], button: go(d, c, d.amount ? 'Pay what is left' : 'See my stay'), why: WHY_STAY } })) as Builder<StayMail>,
  owner_application_received: ((d, c) => ({ subject: 'We have your property owner application', category: 'transactional', block: {
    heading: 'Thanks for applying to list with BOOOK', lines: [hi(d.name), `A person on our owner team reads every application and calls you to talk about your property, the fee and the next steps.${c.replyPromise ? ` ${c.replyPromise}.` : ''}`, 'Nothing is signed or charged at this step.'],
    button: d.callUrl ? go({ url: d.callUrl }, c, 'Pick a time for a call') : { label: 'How management works', href: `${c.origin}/list-your-property` }, why: 'You are getting this email because you applied to list a property on boook.ca.' } })) as Builder<ApplyData>,
  partner_application_received: ((d, c) => ({ subject: 'We have your referral partner application', category: 'transactional', block: {
    heading: 'Thanks for applying to be a partner', lines: [hi(d.name), 'We read every application and reply by email. When you are approved you get your own link and a partner page that shows what you have earned.'],
    button: d.callUrl ? go({ url: d.callUrl }, c, 'Pick a time for a call') : { label: 'How the programme works', href: `${c.origin}/partners` }, why: 'You are getting this email because you applied to the BOOOK referral programme on boook.ca.' } })) as Builder<ApplyData>,
  call_link: ((d, c) => ({ subject: 'Pick a time for your call with BOOOK', category: 'transactional', block: {
    heading: 'When should we call you?', lines: [hi(d.name), 'Pick the day and the time that suit you, and a person on our team calls you then. You can move or cancel the call with the same link.'],
    button: go(d, c, 'Pick a time'), why: WHY_CALL } })) as Builder<LinkData>,
  call_booked: ((d, c) => ({ subject: `Your call with BOOOK: ${callWhen(d.at)}`, category: 'transactional', block: {
    heading: 'Your call is booked', lines: [hi(d.name), 'A person on our team calls you at this time. Keep your phone near you.'], facts: callRows(d), button: go(d, c, 'Move or cancel the call'), why: WHY_CALL } })) as Builder<CallMail>,
  call_reminder: ((d, c) => ({ subject: `Reminder: we call you at ${callTime(d.at)}`, category: 'transactional', block: {
    heading: 'We call you soon', lines: [hi(d.name), 'This is a reminder of the call you booked with us.', 'Does the time not suit you any more? Move it with the button.'], facts: callRows(d), button: go(d, c, 'Move or cancel the call'), why: WHY_CALL } })) as Builder<CallMail>,
  call_cancelled: ((d, c) => ({ subject: 'Your call with BOOOK is cancelled', category: 'transactional', block: {
    heading: 'Your call is cancelled', lines: [hi(d.name), d.byUs ? 'We are sorry: we cannot call you at the time you booked. Pick another time with the button, or reply to this email.' : 'You cancelled the call, so we do not call you. You can pick another time whenever it suits you.'],
    quote: d.note, facts: [['It was', `${callWhen(d.at)}, Toronto time`]], button: go(d, c, 'Pick another time'), why: WHY_CALL } })) as Builder<CallMail>,
  owner_welcome: ((d, c) => ({ subject: 'Welcome to BOOOK, your owner account is ready', category: 'transactional', block: {
    heading: 'Your owner account is ready', lines: [hi(d.name), 'Welcome to BOOOK. In your owner account you add your property with its address and photos, sign the management agreement, set up your payouts, and see every stay and statement.',
      'The button signs you in. It works once, for 7 days. After that, sign in any time with your email address and we send you a new link.'],
    button: { label: 'Open my owner account', href: `${c.origin}${d.url}` }, why: WHY_OWNER } })) as Builder<LinkData>,
  stay_offer_ended: notice('Ask for these dates again', WHY_GUEST, '/book'),
  stay_offer_withdrawn: notice('Open the offer', WHY_GUEST, '/book'),
  guest_id_approved: notice('See my stay', WHY_STAY, '/account'),
  payment_etransfer_declined: notice('See how to pay', WHY_STAY, '/account'),
  payment_corrected: notice('See my stay', WHY_STAY, '/account'),
  stay_payment_link: notice('Pay now', WHY_STAY, '/account'),
  stay_payment_plan: notice('See what is next', WHY_STAY, '/account'),
  stay_payment_due: notice('Pay this part', WHY_STAY, '/account'),
  stay_payment_late: notice('Pay this part', WHY_STAY, '/account'),
  invoice_sent: notice('See the invoice and pay', WHY_BILL, '/'),
  invoice_receipt: notice('See the invoice', WHY_BILL, '/'),
  invoice_overdue: notice('See the invoice and pay', WHY_BILL, '/'),
  invoice_refund: notice('See the invoice', WHY_BILL, '/'),
  gift_card: notice('Find a stay', WHY_GIFT, '/book'),
  owner_terms_fee: notice('Open my owner account', WHY_OWNER),
  owner_terms_change: notice('Read the terms', WHY_OWNER, '/terms'),
  partner_terms_change: notice('Read the terms', WHY_PARTNER, '/terms'),
  // a campaign, a newsletter or a win-back email (0285): the words an Admin approved
  campaign_email: ((d, c) => ({ subject: d.subject, category: 'marketing', block: {
    heading: d.heading, lines: [hi(d.name), ...d.body.split(/\n+/).map((x) => x.trim()).filter(Boolean)], ...(d.button_label && d.button_path ? { button: { label: d.button_label, href: `${c.origin}${d.button_path}` } } : {}), why: WHY_YES(d.address) } })) as Builder<CampaignMail>,
  new_places: ((d, c) => ({ subject: d.subject, category: 'marketing', block: {
    heading: d.heading, lines: [hi(d.name), d.body], facts: d.places.slice(0, 6).map((p): [string, string] => [`${p.title}, ${p.location}, ${p.price}`, `${c.origin}${p.path}`]),
    button: { label: d.places.length === 1 ? 'See the place' : 'See every place', href: `${c.origin}${d.places.length === 1 ? d.places[0]!.path : '/book'}` }, why: WHY_YES(d.address) } })) as Builder<CampaignMail>,
  calendar_invite: invite(false),
  staff_calendar_invite: invite(true),
  stay_again: ((d, c) => ({ subject: 'Would you like to stay with us again?', category: 'marketing', block: {
    heading: 'Would you like to stay again?', lines: [`Thank you for staying at ${d.place}. Are you planning another trip? Pick your dates and see the price before you ask.`, 'Would you like a person to help? Reply to this email.'],
    button: go(d, c, 'Pick my dates'), why: `You are getting this email because you agreed to emails from BOOOK. BOOOK, ${d.address}.` } })) as Builder<{ place: string; url: string; address: string }>,
  lead_follow_up: ((d, c) => ({ subject: 'Do you still need help from BOOOK?', category: 'marketing', block: {
    heading: 'Do you still need help?', lines: [`We were in touch about your ${d.form.charAt(0).toLowerCase() + d.form.slice(1)} and have not heard back. Reply to this email and a person on our team picks it up.`, 'Did you find something else? Then you do not have to do anything. We do not ask again.'],
    button: { label: 'See every place', href: `${c.origin}/book` }, why: `You are getting this one email because you wrote to us or called us. BOOOK, ${d.address}.` } })) as Builder<{ form: string; address: string }>,
  owner_agreement_ready: notice('Read and sign', WHY_OWNER),
  owner_agreement_signed: notice('See my signed copy', WHY_OWNER),
  owner_property_submitted: notice('See my property', WHY_OWNER),
  owner_property_changes: notice('Make the changes', WHY_OWNER),
  owner_document_returned: notice('Send it again', WHY_OWNER, '/owner/documents'),
  owner_property_live: notice('See my property', WHY_OWNER),
  owner_property_step: notice('Open my property', WHY_OWNER),
  owner_property_nudge: notice('Open my property', WHY_OWNER),
  checkin_visit_due: notice('Pick a time', WHY_STAY, '/account'),
  checkin_visit_followup: notice('Pick a time', WHY_STAY, '/account'),
  checkin_visit_booked: notice('See my stay', WHY_STAY, '/account'),
  owner_stay_new: notice('See my stays', WHY_OWNER, '/owner/stays'),
  owner_stay_changed: notice('See my stays', WHY_OWNER, '/owner/stays'),
  owner_stay_completed: notice('See my stays', WHY_OWNER, '/owner/stays'),
  owner_weekly_summary: notice('Open my owner account', WHY_OWNER),
  owner_statement_ready: notice('Read my statement', WHY_OWNER, '/owner/statements'),
  owner_expense_added: notice('See my statements', WHY_OWNER, '/owner/statements'),
  owner_payout_sent: notice('See my payouts', WHY_OWNER, '/owner/payouts'),
  owner_payout_setup: notice('Set up my payouts', WHY_OWNER, '/owner/payouts'),
  owner_payout_failed: notice('Check my payout account', WHY_OWNER, '/owner/payouts'),
  owner_offline_decided: notice('See my property', WHY_OWNER),
  owner_fix_details: notice('Update my details', WHY_OWNER, '/owner/profile'),
  guest_fix_details: notice('Update my details', WHY_STAY, '/account'),
  partner_welcome: ((d, c) => ({ subject: 'Welcome to the BOOOK referral programme', category: 'transactional', block: {
    heading: 'You are a BOOOK referral partner', lines: [hi(d.name), 'Your partner page shows your link, the people you referred and what you have earned. First, read and sign the short partner agreement there.',
      `Share your own link: ${c.origin}${d.link}`, 'Keep the partner page link to yourself: anyone with it can see your page. If it gets out, ask us for a new one.'],
    button: { label: 'Open my partner page', href: `${c.origin}${d.portal}` }, why: WHY_PARTNER } })) as Builder<PartnerLinks>,
  partner_commission_earned: partnerNotice,
  partner_commission_approved: partnerNotice,
  partner_payout_sent: partnerNotice,
  partner_payout_setup: partnerNotice,
  partner_payout_failed: partnerNotice,
  stay_checked_in: notice('Open my stay', WHY_STAY, '/account'),
  stay_checked_out: notice('Open my stay', WHY_STAY, '/account'),
  security_new_sign_in: notice('Check my devices', WHY_ACCOUNT, '/account/profile'),
  account_merged: notice('Open my account', WHY_ACCOUNT, '/account'),
  security_email_changed: notice('Open my profile', WHY_ACCOUNT, '/account/profile'),
  security_payout_changed: notice('See my payout account', WHY_ACCOUNT, '/owner/payouts'),
  stay_ask_answer: notice('Open my stay', WHY_STAY, '/account'),
  stay_issue_received: notice('See my report', WHY_STAY, '/account'),
  stay_issue_update: notice('See the answer', WHY_STAY, '/account'),
  damage_claim: notice('Read and answer the claim', WHY_STAY, '/account'),
  damage_claim_settled: notice('Open my stay', WHY_STAY, '/account'),
  review_request: notice('Write my review', WHY_STAY, '/account'),
  review_replied: notice('Read the reply', WHY_STAY, '/account'),
  chat_reply: notice('Read and reply', WHY_STAY, '/account'),
  owner_issue_reported: notice('Open my owner account', WHY_OWNER),
  owner_maintenance: notice('Open my owner account', WHY_OWNER),
  owner_review: notice('Open my owner account', WHY_OWNER),
  rewards_earned: notice('See my points', WHY_REWARDS, '/account/rewards'),
  rewards_tier_up: notice('See my perks', WHY_REWARDS, '/account/rewards'),
  rewards_code: notice('See my code', WHY_REWARDS, '/account/rewards'),
  rewards_expiring: notice('Use my points', WHY_REWARDS, '/account/rewards'),
  stay_charge_proposed: notice('See the evidence and answer', WHY_STAY, '/account'),
  stay_charge_decided: notice('Open my stay', WHY_STAY, '/account'),
  tip_invite: notice('Leave a tip', WHY_STAY, '/account'),
  tip_receipt: notice('Open my stay', WHY_STAY, '/account'),
  birthday_credit: notice('See my code', WHY_REWARDS, '/account/rewards'),
  text_failed: notice('Check my number', WHY_STAY, '/account/notifications'),
  push_stopped: notice('Turn alerts back on', WHY_STAY, '/account/notifications'),
  notice_digest: ((d, c) => ({ subject: d.weekly ? 'Your week at BOOOK' : 'Your day at BOOOK', category: 'transactional', block: {
    heading: d.weekly ? 'What happened this week' : 'What happened today', lines: [hi(d.name), 'You asked for your updates together. Here they are. Emails about money, bookings, agreements and security still come at once.'],
    facts: d.items.map(([t, u]) => [t, u] as [string, string]), button: { label: 'Change how I get these', href: `${c.origin}/account/notifications` }, why: WHY_STAY } })) as Builder<DigestData>,
  chat_reply_visitor: ((d, c) => ({ subject: 'A reply from BOOOK', category: 'transactional', block: {
    heading: 'We replied to your message', lines: [hi(d.name), 'Here is our answer to the message you sent in the chat on boook.ca. Reply to this email or open the chat on the site to keep talking.'],
    quote: d.body, button: { label: 'Open boook.ca', href: `${c.origin}${d.page ?? '/'}` }, why: WHY_CHAT } })) as Builder<ChatMail>,
  lead_reply: ((d, c) => ({ subject: 'Your question to BOOOK', category: 'transactional', block: {
    heading: 'Our answer to you', lines: [hi(d.name), 'Thank you for writing to us on boook.ca. Here is our answer. Reply to this email to keep talking.'],
    quote: d.body, button: { label: 'Open boook.ca', href: `${c.origin}/` }, why: WHY_FORM } })) as Builder<ChatMail>,
  chat_transcript: ((d, c) => ({ subject: 'Your chat with BOOOK', category: 'transactional', block: {
    heading: 'Your chat with us', lines: [hi(d.name), 'The chat is closed. Here is a copy for your records. Reply to this email any time and a person on our team answers.'],
    facts: d.lines, button: { label: 'Browse places', href: `${c.origin}/book` }, why: WHY_CHAT } })) as Builder<ChatMail>,
  dates_open: ((d, c) => ({ subject: `Your dates are open: ${d.listing}`, category: 'transactional', block: {
    heading: 'Your dates are open', lines: ['Hello,', `The nights you asked about at ${d.listing} are available again. Others may be waiting for them too, so send your request soon. Nothing is charged when you ask.`],
    facts: [['Place', d.listing], ['Where', d.location], ['Check-in', day(d.checkIn)], ['Check-out', day(d.checkOut)]], button: go(d, c, 'See the place and request it'), stop: { label: 'Stop these date alerts', href: `${c.origin}${d.stopUrl}` },
    why: 'You are getting this one email because you asked us on boook.ca to tell you when these dates open.' } })) as Builder<DatesOpenMail>,
  finish_request: ((d, c) => ({ subject: 'Your request at BOOOK is not sent yet', category: 'marketing', block: {
    heading: 'You can finish it in a minute', lines: [`You started a form on our website (${d.form.charAt(0).toLowerCase() + d.form.slice(1)}) and it has not reached us as a request yet. The button opens the same page.`,
      'Would you rather have a person help you? Reply to this email. This is the only email we send about it.'],
    button: go(d, c, 'Finish my request'), why: 'You are getting this one email because you typed your address into a form on boook.ca.' } })) as Builder<{ form: string; url: string }>,
  holiday_greeting: ((d, c) => ({ subject: d.subject, category: 'marketing', block: {
    heading: d.subject, lines: [d.hello, d.message, ...(d.points ? [`Our gift to you: ${d.points} in BOOOK Rewards. They are in your account now.`] : []),
      ...(d.code ? [`${d.points ? 'There is also' : 'Our gift to you:'} a code for your next stay with us. Write it in the message of your request. We answer with an offer that has it taken off the nights.`] : [])],
    facts: d.code ? [['Your code', d.code.code], ['What it gives', `${d.code.saves}, once, not with another discount`], ['Send your request by', d.code.until]] : undefined,
    button: d.partner ? undefined : { label: d.code ? 'Find a place to stay' : 'Visit boook.ca', href: `${c.origin}${d.code ? '/book' : '/'}` }, why: `You are getting this email because ${d.partner ? 'we work together' : 'you agreed to emails from BOOOK'}. BOOOK, ${d.address}.` } })) as Builder<GreetingMail>,
  staff_note: ((d, c) => ({ subject: d.title, category: 'staff', block: { heading: d.title, lines: [d.line], button: { label: 'Open it', href: `${c.origin}${d.url}` }, why: WHY_STAFF } })) as Builder<StaffNote>,
  staff_stay_request_new: ((d, c) => ({ subject: `New stay request ${d.number ?? ''}`.trim(), category: 'staff', block: {
    heading: 'New stay request', lines: ['A guest asked for dates. Open it to check the calendar and answer.'],
    facts: [['Request', d.number ?? ''], ['Place', d.listing ?? ''], ['Check-in', d.checkIn ? day(d.checkIn) : ''], ['Check-out', d.checkOut ? day(d.checkOut) : ''], ['Guests', String(d.guests ?? '')]],
    button: { label: 'Open the request', href: `${c.origin}${d.url}` }, why: WHY_STAFF } })) as Builder<StaffData>,
  staff_calendar_conflict: ((d, c) => ({ subject: `Dates clash on ${d.number ?? 'a request'}`, category: 'staff', block: {
    heading: 'Dates clash on the calendar', lines: [`Request ${d.number ?? ''} for ${d.listing ?? 'a listing'} overlaps:`, ...(d.clashes ?? []), 'Open it to move the dates, remove the block or decline.'],
    button: { label: 'Open the request', href: `${c.origin}${d.url}` }, why: WHY_STAFF } })) as Builder<StaffData>,
  staff_enquiry_new: ((d, c) => ({ subject: 'New enquiry on boook.ca', category: 'staff', block: {
    heading: 'New enquiry', lines: [`A new lead came in from ${d.source ?? 'the site'}. Open it to take it and reply.`],
    button: { label: 'Open the lead', href: `${c.origin}${d.url}` }, why: WHY_STAFF } })) as Builder<StaffData>,
  // The daily summary per role (0148): stay numbers and places only, never a guest's name or contact
  staff_daily: ((d, c) => ({ subject: `Your day at BOOOK: ${day(d.day)}`, category: 'staff', block: {
    heading: 'Your day', lines: [hi(d.name), ...d.parts.map((p) => `${p.title} (${p.count}): ${p.items.map(([t]) => t).join('; ')}${p.count > p.items.length ? `; and ${p.count - p.items.length} more` : ''}.`), 'You can switch this email off on the My day page.'],
    button: { label: 'Open my day', href: `${c.origin}/staff/daily` }, why: 'You are getting this email because you work with BOOOK.' } })) as Builder<StaffDaily>,
  staff_evening: round('evening'),
  staff_weekly: round('weekly'),
  // The Admin's daily email (0057, kit sql/admin-email-quiet.sql.tmpl): the staff emails held back since the last one, one
  // line per kind with how many more like it
  admin_digest: ((d, c) => ({ subject: `Your BOOOK daily summary: ${d.count} ${d.count === 1 ? 'update' : 'updates'}`, category: 'staff', block: {
    heading: 'Your daily summary', lines: [`${hi(d.name)} ${d.count} ${d.count === 1 ? 'update' : 'updates'} since the last summary. Nothing here needed you at once.`,
      ...d.items.map((i) => `${i.line}${i.more > 0 ? ` (and ${i.more} more like it)` : ''}`), 'Choose which emails come at once under Settings, Emails to you.'],
    button: { label: 'Open the Admin portal', href: `${c.origin}${d.url}` }, why: WHY_ADMIN } })) as Builder<AdminDigestData>,
  // local businesses and people's own listings (REQ-119)
  supply_invite: ((d, c) => ({ subject: `${d.name.slice(0, 45)} is listed on boook.ca: claim the page for free`, category: 'marketing', block: {
    heading: 'Claim your page on BOOOK', lines: [`Hello ${d.name},`, 'BOOOK is a Canadian site where people look for small stays, boats, jet skis and chauffeurs. Your business is listed there with public facts. You did not ask for this, so nothing is open in your name.',
      'Open the link below to make the page yours. You can add your photos and prices, block the days that are taken, and answer the people who ask for dates. Listing and getting requests cost nothing.',
      'You can also use the link to take the page off the site. That works at once, and we will not write again.'],
    facts: [['Your page now', `${c.origin}${d.page}`]], button: go(d, c, 'Claim my business'), ...photosLink(d.photosUrl, c), why: `${seenAt(d.seenUrl)} BOOOK, ${d.address}.` } })) as Builder<SupplyInvite>,
  supply_ask_open: ((d, c) => ({ subject: `Someone asks for dates: ${d.item}`.slice(0, 88), category: 'marketing', block: {
    heading: 'Someone wants your dates', lines: [`Hello ${d.name},`, 'A visitor on boook.ca asked if you are available on the dates below. Open the link, claim your page in about 3 minutes, and answer yes or no. After a yes, our team arranges the price and payment with them and confirms with you.', 'It is free. If you do not answer, we ask a similar business nearby.'],
    facts: supplyRows(d), button: go({ url: d.url! }, c, 'See the request'), why: `${seenAt(d.seenUrl ?? null)} BOOOK, ${d.address}.` } })) as Builder<SupplyMail>,
  supply_ask: ((d, c) => ({ subject: `New request ${d.number}: ${d.item}`.slice(0, 88), category: 'transactional', block: {
    heading: 'Someone wants your dates', lines: [`Hello ${d.name},`, 'Please say yes or no in your account. After a yes, our team arranges the price and payment with them and confirms with you. If you do not answer, we ask a similar business nearby.'],
    quote: d.message, facts: supplyRows(d), button: go({ url: d.url! }, c, 'Answer the request'), why: WHY_LISTING } })) as Builder<SupplyMail>,
  supply_booked: ((d, c) => ({ subject: `You said yes to ${d.number}`, category: 'transactional', block: {
    heading: 'The dates are yours to host', lines: [`Hello ${d.name},`, 'We told the visitor. Our team sends them the price and how to pay, then confirms with you. There is nothing you need to send them.'],
    facts: supplyRows({ ...d, business: undefined }), button: go({ url: d.url! }, c, 'See the request'), why: WHY_LISTING } })) as Builder<SupplyMail>,
  supply_interest: ((d, c) => ({ subject: 'People are looking at your listing', category: 'transactional', block: {
    heading: 'Interest in your listings', lines: [`Hello ${d.name},`, `${d.n === 1 ? 'Someone' : `${d.n} people`} started a request or looked for a while at: ${d.items.join(', ')}.`, 'Open your listings to see it. Keeping your price, photos and available days up to date brings more requests.'],
    button: go({ url: d.url }, c, 'See the interest'), why: WHY_LISTING } })) as Builder<{ name: string; n: number; items: string[]; url: string }>,
  supply_claim_link: ((d, c) => (d.claim ? { subject: `Your link to claim ${d.business}`.slice(0, 88), category: 'transactional', block: {
    heading: 'Claim your page', lines: [hi(d.name), `You asked for the page of ${d.business}${d.place ? ` in ${d.place}` : ''} on boook.ca. Press the button: your address is confirmed, then you check your details, sign the terms, and your free account is open.`, 'The link works once and only for this address. Do not pass it on.'],
    button: go(d, c, d.proven ? 'Go on where I left off' : 'Claim my business'), ...claimOut(d, c), why: WHY_CLAIM } } : { subject: 'Your link to manage your page on boook.ca', category: 'transactional', block: {
    heading: 'Open your page', lines: [`Hello ${d.name ?? ''},`.replace(' ,', ','), 'You asked for the link to your business page. Use it to manage the page, to remove your photos or to take the page off the site. If you did not ask, ignore this email and nothing changes.'],
    button: go(d, c, d.photos ? 'Remove my photos' : 'Open my page'), ...photosLink(d.photosUrl, c), why: WHY_CLAIM } })) as Builder<LinkData & Partial<ClaimMailData> & { claim?: boolean; photosUrl?: string | null; /** the link was asked for to remove the photos */ photos?: boolean }>,
  supply_claim_reminder: ((d, c) => ({ subject: `${d.last ? 'Last reminder: your page' : 'Finish claiming your page'} on boook.ca`, category: 'transactional', block: {
    heading: 'You are almost there', lines: [hi(d.name), `The page of ${d.business} on boook.ca is not yours yet. ${d.proven ? 'Your address is confirmed and what you filled in is saved.' : 'Press the button to confirm your address. Then you check your details and sign the terms.'}`, ...(d.last ? ['This is our last email about it. The page stays free to claim.'] : [])],
    button: go(d, c, d.proven ? 'Go on where I left off' : 'Claim my business'), ...claimOut(d, c), why: WHY_CLAIM } })) as Builder<ClaimMailData>,
  supply_claim_refused: ((d, c) => ({ subject: 'Your claim of a page on boook.ca', category: 'transactional', block: {
    heading: 'We could not confirm your claim', lines: [hi(d.name), `We checked your claim of ${d.business} and could not confirm that the business is yours. Nothing on the page has changed.`, 'If it is yours, write to us from the address on its website, or tell us which number on the website we can call.'],
    button: { label: 'Write to us', href: `${c.origin}/contact` }, why: WHY_CLAIM } })) as Builder<ClaimMailData>,
  supply_claim_told: ((d, c) => ({ subject: `${d.business.slice(0, 50)} has been claimed on boook.ca`, category: 'transactional', block: {
    heading: 'Your page has an owner now', lines: ['Hello,', `${d.by} claimed the page of ${d.business} on boook.ca and proved an address at its website.`, 'If that is right, there is nothing to do. If you do not know this person, tell us and we take the page back.'],
    button: { label: 'This is not right', href: `${c.origin}/contact` }, why: 'You are getting this email because this address is on the website of the business.' } })) as Builder<ClaimMailData>,
  supply_listing_decided: notice('Open my listings', WHY_LISTING, '/account/listings'),
  supply_request_received: ((d) => ({ subject: `We have your request: ${d.number}`, category: 'transactional', block: {
    heading: 'We have your request', lines: [hi(d.name), 'We will email you shortly. Nothing is booked or charged yet.'],
    facts: supplyRows(d), why: WHY_REQUEST } })) as Builder<SupplyMail>,
  supply_request_by_team: ((d) => ({ subject: `We have your request: ${d.number}`, category: 'transactional', block: {
    heading: 'We have your request', lines: [hi(d.name), 'We will email you shortly. Nothing is booked or charged yet.'],
    facts: supplyRows(d), why: WHY_REQUEST } })) as Builder<SupplyMail>,
  supply_request_accepted: ((d, c) => ({ subject: `Your dates are available: ${d.number}`, category: 'transactional', block: {
    heading: 'Your dates are available', lines: [hi(d.name), 'We will send you the price and how to pay. Nothing is charged until you agree.'],
    quote: d.note, facts: supplyRows(d), button: go({ url: d.url! }, c, 'See the page'), why: WHY_REQUEST } })) as Builder<SupplyMail>,
  supply_request_none: ((d, c) => ({ subject: `About your request ${d.number}`, category: 'transactional', block: {
    heading: 'Your dates are not confirmed yet', lines: [hi(d.name), 'We are still on it and will email you. You can also try other dates or another town.'],
    button: { label: 'Look again', href: `${c.origin}/find` }, why: WHY_REQUEST } })) as Builder<{ name?: string | null; number: string; kind: string }>,
  document_to_sign: signMail('document_to_sign'),
  document_reminder: signMail('document_reminder'),
  document_signed: signMail('document_signed'),
  document_withdrawn: signMail('document_withdrawn'),
  staff_document_signed: signMail('staff_document_signed')
};
export type Code = keyof typeof TEMPLATES;
/** Notices written by the database (app.notice) and emailed by the minute tick, one template shape for all. */
export const NOTICE_CODES = ['security_new_sign_in', 'security_email_changed', 'account_merged', 'security_payout_changed', 'supply_listing_decided', 'owner_agreement_ready', 'owner_agreement_signed', 'owner_property_submitted', 'owner_property_changes', 'owner_document_returned', 'owner_property_live', 'owner_property_step', 'owner_property_nudge',
  'checkin_visit_due', 'checkin_visit_followup', 'checkin_visit_booked', 'owner_stay_new', 'owner_stay_changed',
  'owner_stay_completed', 'owner_weekly_summary', 'owner_statement_ready', 'owner_expense_added', 'owner_payout_sent', 'owner_payout_setup', 'owner_payout_failed', 'owner_offline_decided', 'owner_fix_details', 'guest_fix_details',
  'partner_commission_earned', 'partner_commission_approved', 'partner_payout_sent', 'partner_payout_setup', 'partner_payout_failed',
  'stay_checked_in', 'stay_checked_out', 'stay_ask_answer', 'stay_issue_received', 'stay_issue_update', 'damage_claim', 'damage_claim_settled', 'review_request', 'review_replied', 'chat_reply',
  'owner_issue_reported', 'owner_maintenance', 'owner_review', 'rewards_earned', 'rewards_tier_up', 'rewards_code', 'rewards_expiring',
  'stay_charge_proposed', 'stay_charge_decided', 'tip_invite', 'tip_receipt', 'birthday_credit', 'text_failed', 'push_stopped', 'stay_offer_ended', 'stay_offer_withdrawn', 'guest_id_approved', 'payment_etransfer_declined', 'payment_corrected', 'stay_payment_link', 'stay_payment_plan', 'stay_payment_due', 'stay_payment_late', 'invoice_sent', 'invoice_receipt', 'invoice_overdue', 'invoice_refund', 'gift_card', 'owner_terms_fee', 'owner_terms_change', 'partner_terms_change'] as const satisfies readonly Code[];
/** Emails that go on their own beside the kinds the kit already keeps apart (sign-in, money, papers, late, safety,
 *  summaries, marketing): how to get in, and an alert with its own stop link. */
export const GO_ALONE: readonly Code[] = ['check_in_details', 'dates_open'];
/** Emails to one person that are due in the same minute go as one (kit email/combine). */
export function render<K extends Code>(code: K, data: Parameters<(typeof TEMPLATES)[K]>[0], c: Ctx): Mail {
  const b = (TEMPLATES[code] as Builder<unknown>)(data, c);
  const one = (s: string) => s.replace(/\b([ap]\.m\.)\./g, '$1'); // "4:00 p.m.", then the sentence's own full stop
  return { subject: one(b.subject), category: b.category, html: markTogether(one(layout(b.block, c)), code, b.category, GO_ALONE), text: one(plain(b.block, c)) };
}
