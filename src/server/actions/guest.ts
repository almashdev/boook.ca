'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from './go';
import { addressKey } from '@almash/kit/security';
import { normalisePhone } from '@almash/kit/track';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { foldEmail } from '@/features/mobile/contract';
import { clientIp, env, isProduction, rateIp } from '../env';
import { CHAT_COOKIE, GUEST_COOKIE, requireGuest } from '../guest';
import { queueMail } from '../mail';
import { payOwed } from '../owed';
import { fakeHold, guestHold } from '../deposit-hold';
import { invoiceSaidPut, spendGift } from '../invoices';
import { paymentEvent, payProvider, staffNote, startPayment, stayMail, type MailRow } from '../stays';

// What a guest does: sign the agreement and pay on one page, sign in by emailed link, and look after their stays.
// Every rule is the database's; a refusal comes back to the same page in its own words.
const s = (f: FormData, k: string) => { const v = f.get(k); return typeof v === 'string' ? v.trim() : ''; };
const token = (v: string) => (/^[a-f0-9]{32,80}$/.test(v) ? v : null);
const fail = (to: string, e: unknown): never => { if (e instanceof DbRefusal) redirect(`${to}${to.includes('?') ? '&' : '?'}error=${encodeURIComponent(e.message)}`); throw e; };
const ipKey = async () => addressKey(clientIp(await headers()), env('VISITOR_SALT') ?? 'local');
const rateKeyNow = async () => addressKey(rateIp(await headers()), env('VISITOR_SALT') ?? 'local');

/** Sign and pay on one page: the signature is stored, then the guest goes straight to the payment page. */
export async function signAndPay(f: FormData) {
  const t = token(s(f, 'token'));
  if (!t) redirect('/book');
  const back = `/offer/${t}`;
  let url = back;
  try {
    const r = await rpc<MailRow & { already: boolean }>('offer_sign', { p_token: t, p_name: s(f, 'name'), p_agree: f.get('agree') === 'on', p_ip_key: await ipKey(), p_drawn: s(f, 'drawn') || null });
    if (!r.already) await stayMail('stay_agreement_signed', r, `signed:${r.booking_id}`);
    url = (await startPayment(t)).url;
  } catch (e) {
    if (e instanceof Error && e.message === 'not-open') redirect(`${back}?error=${encodeURIComponent('Card payment is not open yet. Your agreement is signed and we will email you how to pay.')}`);
    if (e instanceof Error && e.message === 'provider') redirect(`${back}?error=${encodeURIComponent('The payment page could not open. Your agreement is signed. Please try the payment again.')}`);
    fail(back, e);
  }
  redirect(url);
}
export async function payAgain(f: FormData) {
  const t = token(s(f, 'token'));
  if (!t) redirect('/book');
  let url = `/offer/${t}`;
  try { url = (await startPayment(t)).url; } catch (e) { if (e instanceof Error && (e.message === 'not-open' || e.message === 'provider')) redirect(`/offer/${t}?error=${encodeURIComponent('The payment page could not open. Please try again in a moment.')}`); fail(`/offer/${t}`, e); }
  redirect(url);
}
/** "I sent the e-Transfer": Finance looks for it. It records no payment (0263). */
export async function etransferSaid(f: FormData) {
  const t = token(s(f, 'token'));
  if (!t) redirect('/book');
  try { await rpc('etransfer_said_put', { p_token: t }); } catch (e) { fail(`/offer/${t}?pay=etransfer`, e); }
  redirect(`/offer/${t}?pay=etransfer`);
}
/** The same for an invoice or a gift card order (0280). */
export async function invoiceSaid(f: FormData) {
  const t = token(s(f, 'token'));
  if (!t) redirect('/');
  try { await invoiceSaidPut(t); } catch (e) { fail(`/invoice/${t}`, e); }
  redirect(`/invoice/${t}`);
}
/** A gift card pays what is open on a signed stay (0280). */
export async function giftUse(f: FormData) {
  const t = token(s(f, 'token'));
  if (!t) redirect('/book');
  const back = `/offer/${t}`;
  let to = back;
  try { const r = await spendGift(t, s(f, 'code'), (await rateKeyNow()) ?? null); to = 'error' in r ? `${back}?error=${encodeURIComponent(r.error)}#gift` : `${back}?gift=1`; } catch (e) { fail(back, e); }
  redirect(to);
}
/** Pay one row of Still to pay: the database says the amount now, and an earlier link of the same row is replaced. */
export async function owedPay(f: FormData) {
  const back = /^\/account(\/stays\/BK-\d{4,9})?$/.test(s(f, 'back')) ? s(f, 'back') : '/account', g = await requireGuest(back);
  let url = back;
  try { url = await payOwed(g.session, s(f, 'key')); } catch (e) { if (e instanceof Error && e.message === 'provider') redirect(`${back}?error=${encodeURIComponent('The payment page could not open. Please try again in a moment.')}`); fail(back, e); }
  redirect(url);
}
/** An offer that ended or was taken back: one tap asks for a new one. */
export async function offerAskAgain(f: FormData) {
  const t = token(s(f, 'token'));
  if (!t) redirect('/book');
  try { await rpc('offer_ask_again', { p_token: t }); } catch (e) { fail(`/offer/${t}`, e); }
  redirect(`/offer/${t}`);
}
/** The stand-in payment page outside production: marks the pending payment paid, exactly as the provider's event would. */
export async function testPay(f: FormData) {
  if (isProduction() || payProvider() !== 'fake') redirect('/');
  const id = s(f, 'payment_id'), t = token(s(f, 'offer')), refused = s(f, 'outcome') === 'fail', back = /^\/account\/stays\/BK-\d{4,9}$/.test(s(f, 'back')) ? s(f, 'back') : null;
  if (!/^[0-9a-f-]{36}$/.test(id) || (!t && !back)) redirect('/');
  const hold = await fakeHold(id, refused);
  if (hold === null) await paymentEvent({ event_id: `fake_evt_${id}_${refused ? 'fail' : 'paid'}`, type: refused ? 'failed' : 'paid', payment_id: id, payment_intent: `fake_pi_${id}`, customer: 'fake_cus' });
  if (hold && back) redirect(`${back}?held=1#deposit`);
  if (refused) redirect(`${back ?? `/offer/${t}`}?error=${encodeURIComponent('The card was refused and nothing was charged. Try again or use another card.')}`);
  redirect(!back ? `/offer/${t}?paid=1` : s(f, 'claim') ? `${back}?paid=1#owed` : `${back}?tipped=1#tip`);
}

/** The damage deposit hold, placed by the guest: the card of the stay once more, or another card on the card page. */
export async function depositHold(f: FormData) {
  const g = await requireGuest(), number = s(f, 'number'), back = `/account/stays/${number}`;
  if (!/^BK-\d{4,9}$/.test(number)) redirect('/account');
  let to = `${back}?held=1#deposit`;
  try {
    const r = await guestHold(g.session, number, s(f, 'how') === 'same' ? 'same' : 'other');
    if ('url' in r) to = r.url; else if ('refused' in r) to = `${back}?error=${encodeURIComponent('The card refused the hold again and nothing was charged. Use another card below.')}#deposit`;
  } catch (e) {
    if (e instanceof Error && (e.message === 'not-open' || e.message === 'provider')) redirect(`${back}?error=${encodeURIComponent('The card page could not open. Nothing was charged. Please try again in a moment, or write to us.')}#deposit`);
    fail(back, e);
  }
  redirect(to);
}

export async function signInLink(f: FormData) {
  const email = foldEmail(s(f, 'email')), next = s(f, 'next'), keep = /^\/(account|owner)(\/|$)/.test(next) ? `&next=${encodeURIComponent(next)}` : '';
  if (!email) redirect(`/account/sign-in?error=${encodeURIComponent('Type the email address of your account.')}${keep}`);
  try {
    const r = await rpc<{ token: string; email: string; name: string | null } | null>('account_link_start', { p_email: email, p_rate_key: await rateKeyNow() });
    if (r) await queueMail(r.email, 'account_sign_in', { name: r.name, url: `/account-link/${r.token}${next.startsWith('/account') || next.startsWith('/owner') ? `?next=${encodeURIComponent(next)}` : ''}` });
  } catch (e) { fail('/account/sign-in', e); }
  redirect(`/account/sign-in?sent=1${keep}`);
}
export async function signOut() {
  const jar = await cookies();
  const session = jar.get(GUEST_COOKIE)?.value;
  if (session) await rpc('account_end', { p_session: session }).catch(() => undefined);
  jar.set({ name: GUEST_COOKIE, value: '', path: '/', maxAge: 0, httpOnly: true, secure: true, sameSite: 'lax' });
  jar.set({ name: CHAT_COOKIE, value: '', path: '/', maxAge: 0, httpOnly: true, secure: true, sameSite: 'lax' });   // the next person at this screen never reads this chat
  redirect('/account/sign-in');
}
export async function secondContact(f: FormData) {
  const g = await requireGuest(), number = s(f, 'number'), back = `/account/stays/${number}`;
  const raw = s(f, 'phone'), phone = raw ? normalisePhone(raw) : null;
  if (raw && !phone) redirect(`${back}?error=${encodeURIComponent('That phone number does not look right. Please check it.')}`);
  try { await rpc('account_contact_set', { p_session: g.session, p_number: number, p: { name: s(f, 'name'), phone } }); } catch (e) { fail(back, e); }
  redirect(`${back}?ok=1`);
}
/** The guest picks a time for their monthly check-in visit (0055). */
export async function checkinPick(f: FormData) {
  const g = await requireGuest(), number = s(f, 'number'), back = `/account/stays/${number}`;
  try { await rpc('account_checkin_pick', { p_session: g.session, p_number: number, p_visit: s(f, 'visit'), p_at: s(f, 'at') }); } catch (e) { fail(back, e); }
  redirect(`${back}?ok=1`);
}
/** More nights, an earlier check-in or a later check-out: asked here, answered by staff, added by the guest's own yes. */
export async function stayAsk(f: FormData) {
  const g = await requireGuest(), number = s(f, 'number'), back = `/account/stays/${number}`;
  let yes = false;
  try { yes = (await rpc<{ approved?: boolean }>('account_ask', { p_session: g.session, p_number: number, p: { kind: s(f, 'kind'), check_out: s(f, 'check_out'), time: s(f, 'time'), note: s(f, 'note') } })).approved === true; } catch (e) { fail(back, e); }
  redirect(`${back}?asked=${yes ? 'yes' : '1'}#change`);
}
export async function stayAskWithdraw(f: FormData) {
  const g = await requireGuest(), number = s(f, 'number'), back = `/account/stays/${number}`;
  const id = /^[0-9a-f-]{36}$/.test(s(f, 'id')) ? s(f, 'id') : null;
  if (!id) redirect(back);
  try { await rpc('account_ask_withdraw', { p_session: g.session, p_number: number, p_id: id }); } catch (e) { fail(back, e); }
  redirect(`${back}?ok=1#change`);
}
export async function stayAskAccept(f: FormData) {
  const g = await requireGuest(), number = s(f, 'number'), back = `/account/stays/${number}`;
  const id = /^[0-9a-f-]{36}$/.test(s(f, 'id')) ? s(f, 'id') : null;
  if (!id) redirect(back);
  let url = `${back}?ok=1#change`;
  try {
    const r = await rpc<{ offer_token: string | null; amount_cents: number }>('account_ask_accept', { p_session: g.session, p_number: number, p_id: id });
    // the change is on the stay now; if the payment page cannot open, the offer page still has the button
    if (r.offer_token && r.amount_cents > 0) url = await startPayment(r.offer_token).then((x) => x.url, () => `/offer/${r.offer_token}`);
  } catch (e) { fail(back, e); }
  redirect(url);
}
export async function askCancel(f: FormData) {
  const g = await requireGuest(), number = s(f, 'number'), back = `/account/stays/${number}`;
  try {
    const r = await rpc<{ number: string; notify: Array<{ email: string }>; url: string }>('account_cancel_ask', { p_session: g.session, p_number: number, p_reason: s(f, 'reason') });
    await staffNote(r.notify, `Guest asked to cancel ${r.number}`, 'Open the stay to cancel it and send the refund the rule gives.', r.url, `cancelask:${r.number}`);
  } catch (e) { fail(back, e); }
  redirect(`${back}?ok=1`);
}
export async function deleteAccount(f: FormData) {
  const g = await requireGuest('/account');
  if (s(f, 'confirm').toLowerCase() !== 'delete') redirect(`/account?error=${encodeURIComponent('Type the word delete to confirm.')}`);
  try { await rpc('account_delete', { p_session: g.session }); } catch (e) { fail('/account', e); }
  const jar = await cookies();
  for (const name of [GUEST_COOKIE, CHAT_COOKIE]) jar.set({ name, value: '', path: '/', maxAge: 0, httpOnly: true, secure: true, sameSite: 'lax' });
  redirect('/account/sign-in?deleted=1');
}

// ---------------------------------------------------------------- during and after the stay
export async function selfCheck(f: FormData) {
  const g = await requireGuest(), number = s(f, 'number'), back = `/account/stays/${number}`;
  try { await rpc('account_self_check', { p_session: g.session, p_number: number, p_step: s(f, 'step') === 'out' ? 'out' : 'in', p_note: s(f, 'note') || null }); } catch (e) { fail(back, e); }
  redirect(`${back}?ok=1`);
}
export async function claimAnswer(f: FormData) {
  const g = await requireGuest(), number = s(f, 'number'), back = `/account/stays/${number}`;
  try { await rpc('account_claim_answer', { p_session: g.session, p_claim: s(f, 'id'), p_accept: s(f, 'accept') === 'true', p_text: s(f, 'text') || null }); } catch (e) { fail(back, e); }
  redirect(`${back}?ok=1#claims`);
}
export async function reviewSubmit(f: FormData) {
  const g = await requireGuest(), number = s(f, 'number'), back = `/account/stays/${number}`;
  let google: string | null = null;
  try {
    const r = await rpc<{ google: string | null }>('account_review_submit', { p_session: g.session, p_number: number,
      p: { rating: s(f, 'rating'), cleanliness: s(f, 'cleanliness'), accuracy: s(f, 'accuracy'), communication: s(f, 'communication'), location: s(f, 'location'), body: s(f, 'body') } });
    google = r.google;
  } catch (e) { fail(back, e); }
  redirect(`${back}?reviewed=1${google ? '&google=1' : ''}#review`);
}
export async function chatSend(f: FormData) {
  const g = await requireGuest(), number = s(f, 'number'), back = `/account/stays/${number}`;
  try { await rpc('account_chat_send', { p_session: g.session, p_number: number, p_body: s(f, 'body') }); } catch (e) { fail(back, e); }
  redirect(`${back}?sent=1#messages`);
}

// ---------------------------------------------------------------- BOOOK Rewards
export async function rewardsRedeem(f: FormData) {
  const g = await requireGuest('/account/rewards');
  let code = '';
  try { code = (await rpc<{ code: string }>('account_rewards_redeem', { p_session: g.session, p_points: Number(s(f, 'points')) || 0 })).code; } catch (e) { fail('/account/rewards', e); }
  redirect(`/account/rewards?code=${encodeURIComponent(code)}`);
}
export async function rewardsCancel(f: FormData) {
  const g = await requireGuest('/account/rewards');
  try { await rpc('account_rewards_cancel', { p_session: g.session, p_code: s(f, 'code') }); } catch (e) { fail('/account/rewards', e); }
  redirect('/account/rewards?ok=1');
}
export async function rewardsBirthday(f: FormData) {
  const g = await requireGuest('/account/rewards');
  const day = /^\d{4}-\d{2}-\d{2}$/.test(s(f, 'birthday')) ? s(f, 'birthday') : null;
  try { await rpc('account_birthday', { p_session: g.session, p_day: day }); } catch (e) { fail('/account/rewards', e); }
  redirect('/account/rewards?ok=1');
}
