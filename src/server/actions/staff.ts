'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from './go';
import { safeNext } from '@almash/kit/security';
import { DbRefusal } from '@/lib/db/repo';
import { decidedMail, linkMail } from '../supply';
import { queueMail } from '../mail';
import { door, requireStaff } from '../session';
import { run, s } from './run';
import { env } from '../env';
import { greetingForm } from '@almash/kit/greetings/model';
import { requestHubCall } from '@almash/kit/comms';
import { etransferReceipts } from '../etransfers';
import { captureCharge } from '../operations';
import { sendFollowUps } from '../carry';
import { after as afterWrite, requestMade } from '../mobile/staff/after';
import { moneyMailsNow, planSaved } from '../invoices';
import { takeDeposit } from '../stay-set';
import { offerMail, payHow, priceSaved, releaseHold, sendRefund, staffNote, stayMail, type MailRow } from '../stays';
import { unusedFiles } from '@/lib/photo-edit';
import { removeFiles } from '../files';
import { checkinFinish, turnoverFinish } from '../finish';
import { readSetting, type SettingAnswer, type SettingRow } from '@/lib/settings-form';
import { addLeadEmail, sendLeadEmail, type LeadEmailResult } from '@almash/kit/email';
import { investorDeps } from '../investor';
import { mailPassedOn } from '../inbox';
import { callLinkMail } from '../calls';

const MAIL = { needs_info: 'stay_request_needs_info', confirmed: 'stay_request_confirmed', declined: 'stay_request_declined', cancelled: 'stay_request_cancelled' } as const;
export async function bookingStatus(f: FormData) {
  return run(f, 'staff_do', 'booking_status', { id: s(f, 'id'), status: s(f, 'status'), reply: s(f, 'reply') }, async (r) => {
    const code = MAIL[r.status as keyof typeof MAIL];
    if (code && typeof r.customer_email === 'string') {
      await queueMail(r.customer_email, code, { name: r.customer_name as string | null, number: String(r.number), listing: String(r.listing_title), checkIn: String(r.check_in), checkOut: String(r.check_out),
        guests: Number(r.guests), token: String(r.token), reply: (r.reply as string | null) ?? null, inTime: r.check_in_time as string | undefined, outTime: r.check_out_time as string | undefined }).catch(() => console.error('status mail could not be queued'));
    }
  });
}
export async function bookingNote(f: FormData) { return run(f, 'staff_do', 'booking_note', { id: s(f, 'id'), text: s(f, 'text') }); }
export async function blockAdd(f: FormData) { return run(f, 'staff_do', 'block_add', { listing_id: s(f, 'listing_id'), from: s(f, 'from'), to: s(f, 'to'), reason: s(f, 'reason') }); }
export async function blockRemove(f: FormData) { return run(f, 'staff_do', 'block_remove', { id: s(f, 'id') }); }
/** Call on the shared line (r44 port, kit 0.1.4): the call is placed in the hub's browser phone from the shared number,
 *  never the staff member's own. The number is read on the server (Sales: only a lead they own). */
export async function leadCall(f: FormData) {
  const back = safeNext(s(f, 'back'), '/staff/leads');
  const staff = await requireStaff(back);
  let url: string;
  try {
    const t = await door<{ phone: string; name: string | null; about: { kind: string; id: string } }>(staff, 'staff_read', 'lead_call', { id: s(f, 'id') });
    const base = env('HUB_INTERNAL_URL'), keyId = env('HUB_KEY_ID'), secret = env('HUB_KEY_SECRET');
    const r = await requestHubCall(base && keyId && secret ? { base, keyId, secret } : null, { to: t.phone, staffId: staff.id, about: t.about, name: t.name });
    if (!r.ok) redirect(`${back}${back.includes('?') ? '&' : '?'}error=${encodeURIComponent(r.message)}`);
    url = r.url;
  } catch (e) {
    if (!(e instanceof DbRefusal)) throw e;
    redirect(`${back}${back.includes('?') ? '&' : '?'}error=${encodeURIComponent(e.message)}`);
  }
  redirect(url);
}
export async function leadAssign(f: FormData) { return run(f, 'staff_do', 'lead_assign', { id: s(f, 'id'), staff_id: s(f, 'staff_id') }); }
export async function leadNote(f: FormData) { return run(f, 'staff_do', 'lead_note', { id: s(f, 'id'), text: s(f, 'text') }); }
export async function leadTake(f: FormData) { return run(f, 'staff_do', 'lead_take', { id: s(f, 'id') }); }
/** The next available lead: takes it and opens it. */
export async function leadNext() {
  const staff = await requireStaff('/staff/leads');
  let to = '/staff/leads';
  try { to = `/staff/leads/${(await door<{ id: string }>(staff, 'staff_do', 'lead_take')).id}`; revalidatePath('/staff', 'layout'); }
  catch (e) { if (!(e instanceof DbRefusal)) throw e; to += `?error=${encodeURIComponent(e.message)}`; }
  redirect(to);
}
/** A booked call with an owner or a partner: email the link to pick a time, or cancel the call (0283). */
export async function leadMeeting(f: FormData) { return run(f, 'staff_do', 'lead_meeting', { id: s(f, 'id'), act: s(f, 'act'), note: s(f, 'note') }, callLinkMail); }
export async function leadGiveBack(f: FormData) { return run(f, 'staff_do', 'lead_give_back', { id: s(f, 'id') }); }
export async function leadOutcome(f: FormData) { return run(f, 'staff_do', 'lead_outcome', { id: s(f, 'id'), how: s(f, 'how'), result: s(f, 'result'), lost_why: s(f, 'lost_why'), again: s(f, 'again'), note: s(f, 'note') }); }
export async function leadStatus(f: FormData) { return run(f, 'staff_do', 'lead_status', { id: s(f, 'id'), status: s(f, 'status'), next_step: s(f, 'next_step') }); }
export async function todoClose(f: FormData) { return run(f, 'staff_do', 'todo_close', { id: s(f, 'id'), note: s(f, 'note') }); }
export async function todoSnooze(f: FormData) { return run(f, 'staff_do', 'todo_snooze', { id: s(f, 'id'), until: new Date(Date.now() + 86_400_000).toISOString() }); }
export async function alertsRead(f: FormData) { return run(f, 'staff_do', 'alerts_read', s(f, 'id') ? { id: s(f, 'id') } : {}); }
export async function listingSave(f: FormData) {
  const keys = ['weekend_price', 'cleaning_fee', 'weekly_discount_pct', 'monthly_discount_pct', 'min_nights', 'deposit', 'access_code', 'access_notes', 'id', 'category', 'title', 'description', 'search_copy', 'location_label', 'market', 'city_id', 'area_id', 'price', 'price_unit', 'monthly_price', 'max_guests', 'images', 'property_type', 'bedrooms', 'beds', 'baths', 'amenities', 'house_rules', 'check_in_time', 'check_out_time', 'exact_address', 'status'];
  const p: Record<string, unknown> = Object.fromEntries(keys.map((k) => [k, s(f, k)]));
  for (const k of ['is_sample', 'featured', 'available', 'instant_book']) p[k] = f.get(k) === 'on';
  return run(f, 'admin_do', 'listing_save', p, async (r) => `/admin/listings/${String(r.id)}`);
}
/** Admin, Settings: one setting, read back from its ordinary controls (lib/settings-form.ts) with the stored value as its shape. Answers in place, so what was typed stays. */
export async function settingSave(_was: SettingAnswer, f: FormData): Promise<SettingAnswer> {
  const staff = await requireStaff('/admin/settings'), key = s(f, 'key');
  try {
    const row = (await door<SettingRow[]>(staff, 'admin_read', 'settings')).find((x) => x.key === key);
    if (!row) return { error: 'That setting does not exist.' };
    const got = readSetting(row, (name) => { const all = f.getAll(name).filter((x): x is string => typeof x === 'string'); return all.length > 1 ? all : (all[0] ?? null); });
    if ('error' in got) return got;
    await door(staff, 'admin_do', 'setting_set', { key, value: got.value });
  } catch (e) { if (!(e instanceof DbRefusal)) throw e; return { error: e.message }; }
  revalidatePath('/', 'layout');   // this page, and the public pages kept for a while
  return { ok: 'Saved. The site follows within a minute.' };
}
export async function gscDisconnect(f: FormData) { return run(f, 'admin_do', 'gsc_disconnect', {}); }
export async function citySet(f: FormData) { return run(f, 'admin_do', 'city_set', { id: s(f, 'id'), active: s(f, 'active') === 'true' }); }
/** Local businesses (REQ-119): publish a posted listing or say what to change; hide, show, remove a business, or send it its link. */
export async function supplyItem(f: FormData) { return run(f, 'staff_do', 'supply_item', { id: s(f, 'id'), do: s(f, 'do'), note: s(f, 'note') }, (r) => decidedMail(r)); }
export async function supplyBusiness(f: FormData) { return run(f, 'staff_do', 'supply_business', { id: s(f, 'id'), do: s(f, 'do'), email: s(f, 'email'), note: s(f, 'note') }, (r) => linkMail(r)); }
/** A claim of a business page: checked (the link goes out), refused, ended, or undone by an Admin (0185). */
export async function supplyClaim(f: FormData) { return run(f, 'staff_do', 'supply_claim_do', { id: s(f, 'id'), do: s(f, 'do'), note: s(f, 'note') }, (r) => linkMail(r)); }
export async function bugReport(f: FormData) { return run(f, 'staff_do', 'bug_report', { page: s(f, 'page'), body: s(f, 'body') }); }
export async function bugReportSet(f: FormData) { return run(f, 'admin_do', 'bug_report_set', { id: s(f, 'id'), status: s(f, 'status'), note: s(f, 'note'), fixed_in: s(f, 'fixed_in') }); }
export async function bugClose(f: FormData) { return run(f, 'admin_do', 'bug_close', { id: s(f, 'id'), status: s(f, 'status') }); }
export async function ownerStep(f: FormData) { return run(f, 'admin_do', 'owner_step', { code: s(f, 'code'), done: s(f, 'done') === 'true' }); }

// ---------------------------------------------------------------- R2: offers, money, check-in and check-out
const mail = (r: Record<string, unknown>) => r as unknown as MailRow;
/** The offer email as the guest would get it. Nothing is saved or sent (app.d_offer_preview takes its own work back). */
export async function offerPreview(f: FormData): Promise<{ subject: string; html: string } | { error: string }> {
  const id = s(f, 'id'), staff = await requireStaff(`/staff/requests/${id}`);
  try {
    const m = await offerMail(await door<MailRow>(staff, 'staff_do', 'offer_preview', { id, discount: s(f, 'discount'), discount_label: s(f, 'discount_label'), code: s(f, 'code'), message: s(f, 'message'), hours: s(f, 'hours') }));
    return { subject: m.subject, html: m.html };
  } catch (e) { if (e instanceof DbRefusal) return { error: e.message }; throw e; }
}
export async function offerSend(f: FormData) {
  return run(f, 'staff_do', 'offer_send', { id: s(f, 'id'), discount: s(f, 'discount'), discount_label: s(f, 'discount_label'), code: s(f, 'code'), message: s(f, 'message'), hours: s(f, 'hours') },
    async (r) => { await stayMail('stay_offer_sent', mail(r), `offer:${String(r.offer_id)}`); });
}
/** One line, a new line or the dates of an offer or a signed stay. */
export async function priceChange(f: FormData) {
  return run(f, 'staff_do', 'price_change', { id: s(f, 'id'), op: s(f, 'op'), line: s(f, 'line'), amount: s(f, 'amount'), label: s(f, 'label'), less: s(f, 'less'), check_in: s(f, 'check_in'), check_out: s(f, 'check_out'), message: s(f, 'message'), tell: f.get('tell') === 'on' }, priceSaved);
}
export async function priceTell(f: FormData) { return run(f, 'staff_do', 'price_tell', { id: s(f, 'id') }, priceSaved); }
export async function offerWithdraw(f: FormData) { return run(f, 'staff_do', 'offer_withdraw', { id: s(f, 'id'), note: s(f, 'note') }); }
/** A link to pay what is open; an e-Transfer that did not work; a payment typed on the wrong stay or with a wrong amount (0263). */
export async function payLink(f: FormData) { return run(f, 'staff_do', 'pay_link', { id: s(f, 'id'), note: s(f, 'note') }); }
/** A long stay paid in parts (0279). */
export async function payPlanSet(f: FormData) { return run(f, 'staff_do', 'pay_plan_set', { id: s(f, 'id'), parts: s(f, 'parts') }, planSaved); }
export async function payPlanMove(f: FormData) { return run(f, 'staff_do', 'pay_plan_move', { id: s(f, 'id'), n: s(f, 'n'), due_on: s(f, 'due_on') }, planSaved); }
export async function payPlanRemove(f: FormData) { return run(f, 'staff_do', 'pay_plan_remove', { id: s(f, 'id') }, planSaved); }
/** Invoices to anyone, and the gift cards sold on the site (0280). */
export async function invoiceSave(f: FormData) {
  const p: Record<string, unknown> = Object.fromEntries(['id', 'partner_id', 'to_name', 'company', 'email', 'tax_pct', 'due_on', 'note', 'booking_id'].map((k) => [k, s(f, k)]));
  p.use_deposit = f.get('use_deposit') === 'on';
  for (const i of [1, 2, 3, 4, 5]) { p[`item${i}`] = s(f, `item${i}`); p[`amount${i}`] = s(f, `amount${i}`); }
  return run(f, 'staff_do', 'invoice_save', p, async (r) => `/staff/invoices?on=${String(r.id)}`);
}
export async function invoiceSend(f: FormData) { return run(f, 'staff_do', 'invoice_send', { id: s(f, 'id') }, moneyMailsNow); }
export async function invoicePay(f: FormData) { return run(f, 'staff_do', 'invoice_pay', { id: s(f, 'id'), amount: s(f, 'amount'), method: s(f, 'method'), note: s(f, 'note') }, moneyMailsNow); }
export async function invoiceRefund(f: FormData) { return run(f, 'staff_do', 'invoice_refund', { id: s(f, 'id'), amount: s(f, 'amount'), method: s(f, 'method'), note: s(f, 'note'), mistake: f.get('mistake') === 'on' }, moneyMailsNow); }
/** The held deposit an invoice uses is taken from the card (0305). */
export async function invoiceDepositTake(f: FormData) { return run(f, 'staff_do', 'invoice_deposit_take', { id: s(f, 'id') }, async (r) => { await takeDeposit(r); await moneyMailsNow(); }); }
export async function invoiceVoid(f: FormData) { return run(f, 'staff_do', 'invoice_void', { id: s(f, 'id') }); }
export async function giftResend(f: FormData) { return run(f, 'staff_do', 'gift_resend', { id: s(f, 'id') }, moneyMailsNow); }
export async function etransferDeclined(f: FormData) { return run(f, 'staff_do', 'etransfer_declined', { id: s(f, 'id'), reason: s(f, 'reason') }); }
export async function paymentFix(f: FormData) { return run(f, 'staff_do', 'payment_fix', { id: s(f, 'id'), payment_id: s(f, 'payment_id'), reason: s(f, 'reason'), to: s(f, 'to') }, (r) => afterWrite('payment_fix', r, {})); }
export async function leadFollowupSend(f: FormData) { return run(f, 'staff_do', 'lead_followup_send', { ids: f.getAll('ids').filter((x) => typeof x === 'string').join(',') }, sendFollowUps); }
export async function ownerFeePlan(f: FormData) { return run(f, 'admin_do', 'owner_fee_plan', { owner_id: s(f, 'owner_id'), pct: s(f, 'pct'), from: s(f, 'from'), reason: s(f, 'reason') }); }
export async function ownerFeePlanCancel(f: FormData) { return run(f, 'admin_do', 'owner_fee_plan_cancel', { id: s(f, 'id') }); }
export async function signPaper(f: FormData) {
  return run(f, 'staff_do', 'sign_paper', { id: s(f, 'id'), name: s(f, 'name') }, async (r) => { if (r.confirmed) await stayMail('stay_confirmed', mail(r), `confirmed:${String(r.booking_id)}`); });
}
export async function paymentManual(f: FormData) {
  return run(f, 'staff_do', 'payment_manual', { id: s(f, 'id'), amount: s(f, 'amount'), method: s(f, 'method'), note: s(f, 'note'), kind: s(f, 'kind'), anyway: f.get('anyway') === 'on' }, async (r) => {
    await stayMail('payment_receipt', mail(r), `pay:${String(r.payment_id)}`, { amount: String(r.amount), how: payHow(r.method) });
    if (r.confirmed) await stayMail('stay_confirmed', mail(r), `confirmed:${String(r.booking_id)}`);
  });
}
/** An e-Transfer that waits for a person: recorded on what it pays, or closed with a note. */
export async function etransferSettle(f: FormData) {
  f.set('back', '/staff/money');
  return run(f, 'staff_do', 'bank_receipt_settle', { id: s(f, 'id'), do: s(f, 'do'), item: s(f, 'item'), note: s(f, 'note') }, async () => { await etransferReceipts(); await moneyMailsNow(); });
}
export async function etransferSwitch(f: FormData) {
  f.set('back', '/staff/money');
  return run(f, 'staff_do', 'bank_receipt_switch', { on: s(f, 'on') === 'on' });
}
export async function refund(f: FormData) {
  return run(f, 'staff_do', 'refund', { id: s(f, 'id'), amount: s(f, 'amount'), note: s(f, 'note') }, async (r) => {
    // above the Finance limit the refund waits for an Admin other than the person who asked
    if (r.waiting) { await staffNote(r.notify as Array<{ email: string }>, `A refund of ${String(r.amount)} on ${String(r.number)} waits for you`, 'It is above the Finance limit, so an Admin other than the person who asked approves or declines it.', '/staff/approvals', `refundask:${String(r.ask_id)}`); return; }
    await sendRefund(r as unknown as Parameters<typeof sendRefund>[0], s(f, 'note') || null);
  });
}
export async function stayCancel(f: FormData) {
  const byUs = f.get('by_us') === 'on';
  return run(f, 'staff_do', 'stay_cancel', { id: s(f, 'id'), reason: s(f, 'reason'), by_us: byUs }, async (r) => {
    const paid = Number(r.paid_cents) > 0;
    if (byUs) await stayMail('stay_cancelled_by_us', mail(r), `cancel:${String(r.booking_id)}`, { amount: paid ? String(r.refund) : null, reason: String(r.reason ?? '') });
    else if (paid) await stayMail('stay_cancelled_paid', mail(r), `cancel:${String(r.booking_id)}`, { amount: Number(r.refund_cents) > 0 ? String(r.refund) : null });
    else if (typeof r.to === 'string') await queueMail(r.to, 'stay_request_cancelled', { name: r.name as string | null, number: String(r.number), listing: String(r.listing), checkIn: String(r.check_in), checkOut: String(r.check_out), guests: Number(r.guests), token: String(r.token), reply: String(r.reason ?? '') }, `cancel:${String(r.booking_id)}`);
  });
}
export async function depositRelease(f: FormData) {
  return run(f, 'staff_do', 'deposit_release', { payment_id: s(f, 'payment_id'), reason: s(f, 'reason') }, async (r) => { await releaseHold(r as unknown as Parameters<typeof releaseHold>[0]); });
}
export async function depositClear(f: FormData) { return run(f, 'staff_do', 'deposit_clear', { id: s(f, 'id'), source: s(f, 'source'), reason: s(f, 'reason') }); }
export async function checkIn(f: FormData) { return run(f, 'staff_do', 'check_in', { id: s(f, 'id'), reason: s(f, 'reason') }); }
export async function checkOut(f: FormData) { return run(f, 'staff_do', 'check_out', { id: s(f, 'id') }); }
/** A check-in or check-out put right: the time it happened, or taken back. Nobody is written to. */
export async function stepFix(f: FormData) { return run(f, 'staff_do', 'step_fix', { id: s(f, 'id'), step: s(f, 'step'), op: s(f, 'op'), day: s(f, 'day'), time: s(f, 'time'), reason: s(f, 'reason') }); }
export async function bufferOverride(f: FormData) { return run(f, 'staff_do', 'buffer_override', { id: s(f, 'id'), reason: s(f, 'reason') }); }
export async function bookingCreate(f: FormData) {
  const { normalisePhone } = await import('@almash/kit/track');
  const raw = s(f, 'phone'), phone = raw ? normalisePhone(raw) : '';
  if (raw && !phone) redirect(`/staff/requests/new?error=${encodeURIComponent('That phone number does not look right. Please check it.')}`);
  const p = { listing_id: s(f, 'listing_id'), name: s(f, 'name'), email: s(f, 'email').toLowerCase(), phone, check_in: s(f, 'check_in'), check_out: s(f, 'check_out'), guests: s(f, 'guests'), message: s(f, 'message'), lead_id: s(f, 'lead_id') };
  return run(f, 'staff_do', 'booking_create', p, async (r) => { await requestMade(r, p); return `/staff/requests/${String(r.booking_id)}`; });
}
export async function feedAdd(f: FormData) { return run(f, 'staff_do', 'feed_add', { listing_id: s(f, 'listing_id'), name: s(f, 'name'), url: s(f, 'url') }); }
export async function feedRemove(f: FormData) { return run(f, 'staff_do', 'feed_remove', { id: s(f, 'id') }); }
export async function taxSave(f: FormData) {
  return run(f, 'admin_do', 'tax_save', { id: s(f, 'id'), city_id: s(f, 'city_id'), code: s(f, 'code'), label: s(f, 'label'), rate: s(f, 'rate'), base: s(f, 'base'), max_nights: s(f, 'max_nights'), active: f.get('active') === 'on' });
}
export async function payoutBankVerify(f: FormData) { return run(f, 'admin_do', 'payout_bank_verify', { id: s(f, 'id') }); }
export async function payoutApprove(f: FormData) { return run(f, 'admin_do', 'payout_approve', { id: s(f, 'id') }); }
export async function payoutSwitch(f: FormData) { return run(f, 'admin_do', 'payout_switch', { on: s(f, 'on') === 'true' }); }
export async function placeFacts(f: FormData) { return run(f, 'admin_do', 'place_facts', { slug: s(f, 'slug'), population: s(f, 'population'), lat: s(f, 'lat'), lng: s(f, 'lng'), source: s(f, 'source') }); }

// ---------------------------------------------------------------- R3: turnovers, charges after the stay, guest ID
export async function turnoverAssign(f: FormData) {
  return run(f, 'staff_do', 'turnover_assign', { id: s(f, 'id'), staff_id: s(f, 'staff_id') }, async (r) => {
    if (typeof r.email === 'string') await staffNote([{ email: r.email }], `Turnover for you: ${String(r.listing)}`, `You have a turnover at ${String(r.listing)}, to be done by ${new Date(String(r.due_at)).toLocaleString('en-CA', { timeZone: 'America/Toronto', dateStyle: 'medium', timeStyle: 'short' })}.`, `/staff/turnovers/${String(r.id)}`, `turnover:${String(r.id)}:${r.email}`);
  });
}
// Monthly check-in visits for long stays and the owner onboarding board (0055)
export async function checkinBook(f: FormData) { return run(f, 'staff_do', 'checkin', { op: 'book', id: s(f, 'id'), at: s(f, 'at') }); }
export async function checkinSkip(f: FormData) { return run(f, 'staff_do', 'checkin', { op: 'skip', id: s(f, 'id'), reason: s(f, 'reason') }); }
export async function checkinComplete(f: FormData) {
  return run(f, 'staff_do', 'checkin', checkinFinish(f));
}
export async function checkinSettings(f: FormData) {
  return run(f, 'admin_do', 'checkin_settings', { enabled: f.get('enabled') === 'on', min_nights: Number(s(f, 'min_nights')), interval_days: Number(s(f, 'interval_days')), lead_days: Number(s(f, 'lead_days')),
    day_start: Number(s(f, 'day_start')), day_end: Number(s(f, 'day_end')), photo_min: Number(s(f, 'photo_min')), checklist: s(f, 'checklist').split('\n').map((x) => x.trim()).filter(Boolean) });
}
export async function ownerNudge(f: FormData) { return run(f, 'staff_do', 'owner_nudge', { listing_id: s(f, 'listing_id') }); }
export async function ownerStageOverride(f: FormData) { return run(f, 'admin_do', 'owner_stage_override', { listing_id: s(f, 'listing_id'), code: s(f, 'code'), status: s(f, 'status'), note: s(f, 'note') }); }
export async function crewFirst(f: FormData) { return run(f, 'admin_do', 'crew_first', { staff_id: s(f, 'staff_id') }); }
export async function turnoverStart(f: FormData) { return run(f, 'staff_do', 'turnover_start', { id: s(f, 'id') }); }
export async function turnoverCheck(f: FormData) { return run(f, 'staff_do', 'turnover_check', { id: s(f, 'id'), i: Number(s(f, 'i')), done: s(f, 'done') !== 'false', problem: s(f, 'problem') === 'true', note: s(f, 'note') }); }
export async function turnoverDone(f: FormData) { return run(f, 'staff_do', 'turnover_done', turnoverFinish(f)); }
export async function chargeAdd(f: FormData) { return run(f, 'staff_do', 'charge_add', { id: s(f, 'id'), kind: s(f, 'kind'), units: s(f, 'units'), amount: s(f, 'amount'), reason: s(f, 'reason') }); }
export async function chargeNote(f: FormData) { return run(f, 'staff_do', 'charge_evidence', { charge_id: s(f, 'charge_id'), kind: 'note', label: s(f, 'label') }); }
export async function tipSharePaid(f: FormData) { return run(f, 'staff_do', 'tip_share_paid', { id: s(f, 'id'), ref: s(f, 'ref') }); }
export async function chargeDecide(f: FormData) {
  return run(f, 'staff_do', 'charge_decide', { charge_id: s(f, 'charge_id'), decision: s(f, 'decision'), amount: s(f, 'amount'), note: s(f, 'note') }, async (r) => {
    if (!r.waived && Number(r.capture_cents) > 0) await captureCharge(r as unknown as Parameters<typeof captureCharge>[0]);
  });
}
export async function idReview(f: FormData) {
  return run(f, 'staff_do', 'id_review', { id: s(f, 'id'), approve: s(f, 'approve') === 'true', code: s(f, 'code'), reason: s(f, 'reason') }, async (r) => {
    if (!r.approved) await stayMail('guest_id_refused', r as unknown as MailRow, `idrefused:${String(r.booking_id)}:${Date.now()}`, { reason: (r.reason as string | null) ?? null });
  });
}

// ---------------------------------------------------------------- R4: owners, statements, payouts, partners, approvals
export async function ownerApprove(f: FormData) {
  const { normalisePhone } = await import('@almash/kit/track');
  const raw = s(f, 'phone'), phone = raw ? normalisePhone(raw) : '';
  if (raw && !phone) redirect(`${safeNext(s(f, 'back'), '/staff/owners')}?error=${encodeURIComponent('That phone number does not look right. Please check it.')}`);
  return run(f, 'staff_do', 'owner_approve', { lead_id: s(f, 'lead_id'), name: s(f, 'name'), email: s(f, 'email').toLowerCase(), phone, company: s(f, 'company') }, async (r) => {
    await queueMail(String(r.email), 'owner_welcome', { name: r.name as string | null, url: `/account-link/${String(r.token)}?next=/owner` }, `welcome:${String(r.id)}`);
    return `/staff/owners/${String(r.id)}`;
  });
}
export async function ownerUpdate(f: FormData) { return run(f, 'admin_do', 'owner_update', { id: s(f, 'id'), fee_pct: s(f, 'fee_pct'), fee_reason: s(f, 'fee_reason'), status: s(f, 'status'), company: s(f, 'company'), notes: s(f, 'notes') }); }
/** One tap: remind the owner to sign the agreement waiting for them. */
export async function agreementRemind(f: FormData) { return run(f, 'staff_do', 'agreement_remind', { owner_id: s(f, 'owner_id') }); }
export async function agreementSend(f: FormData) { return run(f, 'staff_do', 'agreement_send', { owner_id: s(f, 'owner_id'), listing_id: s(f, 'listing_id'), fee_pct: s(f, 'fee_pct'), reason: s(f, 'reason'), plan: s(f, 'plan'), tiers: s(f, 'tiers'), monthly: s(f, 'monthly'), starts: s(f, 'starts') }); }
/** An owner's file: approved with the day it ends, or sent back with what is missing. */
export async function ownerDocumentReview(f: FormData) { return run(f, 'staff_do', 'owner_document_review', { id: s(f, 'id'), decision: s(f, 'decision'), reason: s(f, 'reason'), expires_on: s(f, 'expires_on') }); }
export async function listingReview(f: FormData) { return run(f, 'staff_do', 'listing_review', { id: s(f, 'id'), decision: s(f, 'decision'), note: s(f, 'note') }); }
export async function listingOwner(f: FormData) { return run(f, 'admin_do', 'listing_owner', { listing_id: s(f, 'listing_id'), owner_id: s(f, 'owner_id') }); }
export async function staffPhotoChange(f: FormData) {
  return run(f, 'staff_do', 'photo_change', { listing_id: s(f, 'listing_id'), photo_id: s(f, 'photo_id'), action: s(f, 'action') }, async (r) => { await removeFiles(unusedFiles(r)); });
}
export async function staffTermsAck(f: FormData) { return run(f, 'staff_do', 'terms_ack', { id: Number(s(f, 'id')) }); }
export async function termsPublish(f: FormData) { return run(f, 'admin_do', 'terms_publish', { audience: s(f, 'audience'), url: s(f, 'url'), title: s(f, 'title'), summary: s(f, 'summary'), starts_on: s(f, 'starts_on') }); }
export async function socialDo(f: FormData) { return run(f, 'staff_do', 'social', { do: s(f, 'do'), id: s(f, 'id'), month: s(f, 'month'), caption: s(f, 'caption'), url: s(f, 'url') }); }
export async function leadMerge(f: FormData) { return run(f, 'staff_do', 'lead_merge', { keep: s(f, 'keep'), other: s(f, 'other') }); }
export async function ledgerEntry(f: FormData) {
  const p: Record<string, unknown> = { action: s(f, 'action'), id: s(f, 'id'), posted_on: s(f, 'posted_on'), memo: s(f, 'memo'), ref: s(f, 'ref') };
  for (const i of [1, 2, 3, 4, 5, 6, 7, 8]) { p[`account_${i}`] = s(f, `account_${i}`); p[`debit_${i}`] = s(f, `debit_${i}`); p[`credit_${i}`] = s(f, `credit_${i}`); }
  return run(f, 'staff_do', 'ledger_entry', p);
}
export async function ledgerPeriod(f: FormData) { return run(f, 'staff_do', 'ledger_period', { action: s(f, 'action'), month: s(f, 'month') }); }
export async function driveImport(f: FormData) { return run(f, 'staff_do', 'drive_import', { listing_id: s(f, 'listing_id'), link: s(f, 'link') }); }
export async function stayMove(f: FormData) {
  return run(f, 'staff_do', 'stay_move', { id: s(f, 'id'), listing_id: s(f, 'listing_id'), reason: s(f, 'reason') }, async (r) => {
    await stayMail('stay_moved', mail(r), `moved:${String(r.booking_id)}:${Date.now()}`, { reason: String(r.reason ?? '') });
  });
}
export async function statementBuild(f: FormData) { return run(f, 'staff_do', 'statement_build', { owner_id: s(f, 'owner_id'), period: s(f, 'period') }, async (r) => `/staff/statements/${String(r.id)}`); }
export async function statementSend(f: FormData) { return run(f, 'staff_do', 'statement_send', { id: s(f, 'id'), note: s(f, 'note') }); }
export async function statementVoid(f: FormData) { return run(f, 'staff_do', 'statement_void', { id: s(f, 'id'), reason: s(f, 'reason') }); }
/** A cost that comes back every month (0281). The site never records it by itself. */
export async function expenseRepeatAdd(f: FormData) {
  return run(f, 'staff_do', 'expense_repeat_add', { listing_id: s(f, 'listing_id'), amount: s(f, 'amount'), category: s(f, 'category'), note: s(f, 'note'), day: s(f, 'day'), charge_owner: f.get('charge_owner') === 'on' });
}
export async function expenseRepeatDo(f: FormData) { return run(f, 'staff_do', 'expense_repeat_do', { id: s(f, 'id'), do: s(f, 'do'), amount: s(f, 'amount') }); }
/** Finance pays back an expense paid with someone's own money, or declines it with the reason (the person is told). */
export async function reimbursementDecide(f: FormData) { return run(f, 'staff_do', 'reimbursement_decide', { id: s(f, 'id'), decision: s(f, 'decision'), reason: s(f, 'reason') }); }
export async function expenseVoid(f: FormData) { return run(f, 'staff_do', 'expense_void', { id: s(f, 'id') }); }
export async function payoutHold(f: FormData) { return run(f, 'staff_do', 'payout_hold', { id: s(f, 'id'), hold: s(f, 'hold') !== 'false', reason: s(f, 'reason') }); }
export async function payoutAwxRelease(f: FormData) { return run(f, 'admin_do', 'payout_awx_release', { id: s(f, 'id'), checked: s(f, 'checked') }); }
export async function payoutManual(f: FormData) { return run(f, 'staff_do', 'payout_manual', { id: s(f, 'id'), reference: s(f, 'reference') }); }
const partnerWelcome = async (r: Record<string, unknown>) => {
  await queueMail(String(r.email), 'partner_welcome', { name: r.name as string | null, portal: `/partners/portal/${String(r.id)}/${String(r.key)}`, link: `/r/${String(r.code)}` }, `partner_link:${String(r.id)}:${Date.now()}`);
};
export async function partnerAdd(f: FormData) {
  const { normalisePhone } = await import('@almash/kit/track');
  const raw = s(f, 'phone'), phone = raw ? normalisePhone(raw) : '';
  if (raw && !phone) redirect(`/staff/partners?error=${encodeURIComponent('That phone number does not look right. Please check it.')}`);
  return run(f, 'staff_do', 'partner_add', { lead_id: s(f, 'lead_id'), name: s(f, 'name'), email: s(f, 'email').toLowerCase(), phone, kind: s(f, 'kind') || 'agent', business: s(f, 'business') }, partnerWelcome);
}
export async function partnerNewKey(f: FormData) { return run(f, 'staff_do', 'partner_newkey', { id: s(f, 'id') }, partnerWelcome); }
export async function partnerUpdate(f: FormData) { return run(f, 'admin_do', 'partner_update', { id: s(f, 'id'), status: s(f, 'status'), guest_pct: s(f, 'guest_pct'), owner_bounty: s(f, 'owner_bounty') }); }
export async function commissionDecide(f: FormData) { return run(f, 'staff_do', 'commission_decide', { id: s(f, 'id'), decision: s(f, 'decision'), reason: s(f, 'reason') }); }
export async function offlineDecide(f: FormData) { return run(f, 'admin_do', 'offline_decide', { id: s(f, 'id'), approve: s(f, 'approve') === 'true', note: s(f, 'note') }); }
export async function refundDecide(f: FormData) {
  return run(f, 'admin_do', 'refund_decide', { id: s(f, 'id'), approve: s(f, 'approve') === 'true', amount_cents: s(f, 'amount_cents'), reason: s(f, 'reason') }, async (r) => {
    if (r.approved) await sendRefund(r as unknown as Parameters<typeof sendRefund>[0], null);
    else if (typeof r.asker === 'string') await staffNote([{ email: r.asker }], `Refund on ${String(r.number)} declined`, `The refund of ${String(r.amount)} was declined by an Admin. ${s(f, 'reason')}`, '/staff/approvals', `refunddeclined:${s(f, 'id')}`);
  });
}

// ---------------------------------------------------------------- R3 leftovers: problems, claims, maintenance, reviews, chat
export async function issueUpdate(f: FormData) { return run(f, 'staff_do', 'issue_update', { id: s(f, 'id'), status: s(f, 'status'), reply: s(f, 'reply') }); }
export async function claimAdd(f: FormData) { return run(f, 'staff_do', 'claim_add', { booking_id: s(f, 'booking_id'), amount: s(f, 'amount'), reason: s(f, 'reason'), outside_ref: s(f, 'outside_ref') }); }
export async function claimSend(f: FormData) { return run(f, 'staff_do', 'claim_send', { id: s(f, 'id') }); }
export async function claimSettle(f: FormData) { return run(f, 'staff_do', 'claim_settle', { id: s(f, 'id'), outcome: s(f, 'outcome'), amount: s(f, 'amount'), reference: s(f, 'reference'), note: s(f, 'note') }); }
export async function maintAdd(f: FormData) {
  return run(f, 'staff_do', 'maint_add', { listing_id: s(f, 'listing_id'), turnover_id: s(f, 'turnover_id'), issue_id: s(f, 'issue_id'), title: s(f, 'title'), detail: s(f, 'detail'), kind: s(f, 'kind') || 'repair',
    priority: s(f, 'priority') || 'normal', due_on: s(f, 'due_on'), every_days: s(f, 'every_days') });
}
export async function maintUpdate(f: FormData) { return run(f, 'staff_do', 'maint_update', { id: s(f, 'id'), status: s(f, 'status'), due_on: s(f, 'due_on'), priority: s(f, 'priority') }); }
export async function maintDone(f: FormData) { return run(f, 'staff_do', 'maint_done', { id: s(f, 'id'), note: s(f, 'note'), cost: s(f, 'cost'), charge_owner: f.get('charge_owner') === 'on' }); }
export async function reviewReply(f: FormData) { return run(f, 'staff_do', 'review_reply', { id: s(f, 'id'), reply: s(f, 'reply') }); }
export async function reviewAdd(f: FormData) {
  return run(f, 'staff_do', 'review_add', { listing_id: s(f, 'listing_id'), source: s(f, 'source'), rating: s(f, 'rating'), author: s(f, 'author'), body: s(f, 'body'), url: s(f, 'url'), stayed_on: s(f, 'stayed_on') });
}
export async function reviewHide(f: FormData) { return run(f, 'admin_do', 'review_hide', { id: s(f, 'id'), hide: s(f, 'hide') !== 'false', reason: s(f, 'reason') }); }
export async function personOnly(f: FormData) { return run(f, 'staff_do', 'person_only', { id: s(f, 'id'), on: s(f, 'on') === 'true' }); }
/** "This is a customer" on an email that was set aside (0277): it becomes a lead as if it had just come in. */
export async function mailCustomer(id: string): Promise<{ ok: boolean; url?: string; message?: string }> {
  const staff = await requireStaff('/staff/leads?view=aside');
  try { const lead = await mailPassedOn(staff, id); return { ok: true, url: `/staff/leads/${lead}` }; }
  catch (e) { if (!(e instanceof DbRefusal)) throw e; return { ok: false, message: e.message }; }
}

// ---------------------------------------------------------------- people money: credit, commissions, payroll, company statement
const ids = (f: FormData) => f.getAll('ids').filter((v): v is string => typeof v === 'string' && /^[0-9a-f-]{36}$/.test(v));
export async function creditSet(f: FormData) { return run(f, 'admin_do', 'credit_set', { id: s(f, 'id'), staff_id: s(f, 'staff_id'), reason: s(f, 'reason') }); }
export async function commissionApprove(f: FormData) { return run(f, 'admin_do', 'commission_approve', { month: s(f, 'month'), staff_id: s(f, 'staff_id') }); }
export async function commissionPay(f: FormData) { return run(f, 'staff_do', 'commission_pay', { ids: ids(f), method: s(f, 'method'), reference: s(f, 'reference') }); }
export async function staffPaySet(f: FormData) {
  return run(f, 'admin_do', 'staff_pay_set', { staff_id: s(f, 'staff_id'), salary: s(f, 'salary'), hourly: s(f, 'hourly'), currency: s(f, 'currency'), commission_pct: s(f, 'commission_pct'), reason: s(f, 'reason') });
}
export async function payrollStep(f: FormData) {
  return run(f, 'staff_do', 'payroll', { step: s(f, 'step'), id: s(f, 'id'), start: s(f, 'start'), end: s(f, 'end'), line_id: s(f, 'line_id'), hours: s(f, 'hours'), adjust: s(f, 'adjust'),
    adjust_note: s(f, 'adjust_note'), method: s(f, 'method'), reference: s(f, 'reference') });
}
export async function companyStep(f: FormData) { return run(f, 'staff_do', 'company', { step: s(f, 'step'), month: s(f, 'month'), note: s(f, 'note') }); }

// ---------------------------------------------------------------- BOOOK Rewards (Admin)
export async function rewardsAdjust(f: FormData) { return run(f, 'admin_do', 'rewards_adjust', { email: s(f, 'email'), points: Number(s(f, 'points')) || 0, reason: s(f, 'reason') }); }
export async function rewardsTier(f: FormData) { return run(f, 'admin_do', 'rewards_tier', { code: s(f, 'code'), name: s(f, 'name'), min_points: Number(s(f, 'min_points')) || 0, occasion_pct: s(f, 'occasion_pct'), perks: s(f, 'perks') }); }
/** Holiday greetings (0207): the gift, or one holiday's words and day. */
export async function greetingSave(f: FormData) {
  f.set('back', '/admin/rewards?view=holidays');
  return run(f, 'admin_do', 'greeting_save', greetingForm(f));
}
export async function rewardsAction(f: FormData) { return run(f, 'admin_do', 'rewards_action', { code: s(f, 'code'), points: Number(s(f, 'points')) || 0, on: f.get('on') === 'on' }); }

// Data checks (REQ-029): answer a warning (later, or correct with the reason) and email the person what to fix.
export async function dataCheckAnswer(f: FormData) {
  return run(f, 'staff_do', 'data_check_answer', { key: s(f, 'key'), subject_id: s(f, 'subject_id'), answer: s(f, 'answer'), reason: s(f, 'reason') });
}
export async function dataCheckRemind(f: FormData) { return run(f, 'staff_do', 'data_check_remind', { subject: s(f, 'subject'), subject_id: s(f, 'subject_id') }); }

// ---------------------------------------------------------------- what a guest asked to change, and the house guide (0145)
export async function stayAskAnswer(f: FormData) { return run(f, 'staff_do', 'stay_ask', { ask_id: s(f, 'ask_id'), action: s(f, 'action'), amount: s(f, 'amount'), note: s(f, 'note') }); }
export async function houseGuideSave(f: FormData) { return run(f, 'staff_do', 'house_guide', { listing_id: s(f, 'listing_id'), ...Object.fromEntries(['wifi_name', 'wifi_password', 'parking', 'heating', 'garbage', 'appliances', 'shutoffs', 'nearby'].map((k) => [k, s(f, k)])) }); }
/** Email a lead from the site (kit lead-email): the email is made here, never in the browser. */
export async function emailLead(id: string, v: { subject: string; body: string }): Promise<LeadEmailResult> {
  const staff = await requireStaff(`/staff/leads/${id}`);
  const lead = await door<{ staff: Array<{ id: string; name: string }> } | null>(staff, 'staff_read', 'lead', { id });
  if (!lead) return { ok: false, message: 'That lead was not found.' };
  return sendLeadEmail({ brand: investorDeps().brand, id, subject: v.subject, body: v.body, from: lead.staff.find((x) => x.id === staff.id)?.name ?? '', send: (p) => door(staff, 'staff_do', 'lead_email', p), refusal: (e) => (e instanceof DbRefusal ? e.message : null) });
}

/** Email the guest of a stay from its page: the same box, the note goes on the stay (0263). */
export async function emailGuest(id: string, v: { subject: string; body: string }): Promise<LeadEmailResult> {
  const staff = await requireStaff(`/staff/requests/${id}`);
  const r = await door<{ me_name: string | null } | null>(staff, 'staff_read', 'stay', { id });
  if (!r) return { ok: false, message: 'That stay was not found.' };
  return sendLeadEmail({ brand: investorDeps().brand, id: `stay:${id}`, subject: v.subject, body: v.body, from: r.me_name ?? '', send: (p) => door(staff, 'staff_do', 'lead_email', p), refusal: (e) => (e instanceof DbRefusal ? e.message : null) });
}

/** The email address of a lead who left none, as they said it on the phone. */
export async function addLeadAddress(id: string, email: string): Promise<LeadEmailResult> {
  const staff = await requireStaff(`/staff/leads/${id}`);
  return addLeadEmail({ id, email, save: (p) => door(staff, 'staff_do', 'lead_email_add', p), refusal: (e) => (e instanceof DbRefusal ? e.message : null) });
}
