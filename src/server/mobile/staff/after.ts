import 'server-only';
import { dollars } from '@/lib/money';
import { queueMail } from '../../mail';
import { etransferReceipts } from '../../etransfers';
import { captureCharge } from '../../operations';
import { unusedFiles } from '@/lib/photo-edit';
import { removeFiles } from '../../files';
import { decidedMail, linkMail } from '../../supply';
import { callLinkMail } from '../../calls';
import { sendFollowUps } from '../../carry';
import { moneyMailsNow, planSaved } from '../../invoices';
import { takeDeposit } from '../../stay-set';
import { payHow, priceSaved, releaseHold, sendRefund, staffNote, stayMail, type MailRow } from '../../stays';

// What the site does after a write comes back from the door (mail, refund, capture): the same calls, with the same
// arguments, as src/server/actions/staff.ts. Returns a screen to open next, when the site would redirect there.
type R = Record<string, unknown>;
const mail = (r: R) => r as unknown as MailRow;
const MAIL = { needs_info: 'stay_request_needs_info', confirmed: 'stay_request_confirmed', declined: 'stay_request_declined', cancelled: 'stay_request_cancelled' } as const;
const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** A request staff made on the phone: the guest gets the same answer as from the form. */
export async function requestMade(r: R, p: R): Promise<void> {
  await queueMail(str(p.email).trim().toLowerCase(), 'stay_request_received', { name: str(p.name), number: String(r.number), listing: str(r.listing_title), checkIn: str(p.check_in), checkOut: str(p.check_out), guests: Number(p.guests) || 1,
    estimate: Number(r.estimate_cents) > 0 ? dollars(Number(r.estimate_cents)) : null, token: String(r.token) }, `asked:${String(r.booking_id)}`).catch(() => console.error('the answer to a phone request could not be queued'));
}
export async function after(key: string, r: R, p: R): Promise<string | void> {
  switch (key) {
    case 'booking_status': {
      const code = MAIL[r.status as keyof typeof MAIL];
      if (code && typeof r.customer_email === 'string') await queueMail(r.customer_email, code, { name: r.customer_name as string | null, number: String(r.number), listing: String(r.listing_title), checkIn: String(r.check_in), checkOut: String(r.check_out), guests: Number(r.guests), token: String(r.token), reply: (r.reply as string | null) ?? null, inTime: r.check_in_time as string | undefined, outTime: r.check_out_time as string | undefined }).catch(() => console.error('status mail could not be queued'));
      return;
    }
    case 'offer_send': return void (await stayMail('stay_offer_sent', mail(r), `offer:${String(r.offer_id)}`));
    case 'price': return priceSaved(r);
    case 'plan': return planSaved(r);
    case 'money_mail': return moneyMailsNow();
    case 'campaign': return `/staff/campaigns?show=${String(r.id)}`;
    case 'campaigns': return '/staff/campaigns';
    case 'sign_paper': if (r.confirmed) await stayMail('stay_confirmed', mail(r), `confirmed:${String(r.booking_id)}`); return;
    case 'payment_manual':
      await stayMail('payment_receipt', mail(r), `pay:${String(r.payment_id)}`, { amount: String(r.amount), how: payHow(r.method) });
      if (r.confirmed) await stayMail('stay_confirmed', mail(r), `confirmed:${String(r.booking_id)}`);
      return;
    case 'payment_fix':
      if (!r.moved) return;
      await stayMail('payment_receipt', mail(r), `pay:${String(r.payment_id)}`, { amount: String(r.amount), how: payHow(r.method) });
      if (r.confirmed) await stayMail('stay_confirmed', mail(r), `confirmed:${String(r.booking_id)}`);
      return;
    case 'booking_create': await requestMade(r, p); return `/staff/requests/${String(r.booking_id)}`;
    case 'lead_meeting': return callLinkMail(r);
    case 'lead_followup_send': return sendFollowUps(r);
    case 'etransfer': await etransferReceipts(); await moneyMailsNow(); return;
    case 'refund':
      if (r.waiting) { await staffNote(r.notify as Array<{ email: string }>, `A refund of ${String(r.amount)} on ${String(r.number)} waits for you`, 'It is above the Finance limit, so an Admin other than the person who asked approves or declines it.', '/staff/approvals', `refundask:${String(r.ask_id)}`); return; }
      await sendRefund(r as unknown as Parameters<typeof sendRefund>[0], str(p.note) || null); return;
    case 'stay_cancel': {
      const byUs = p.by_us === true; const paid = Number(r.paid_cents) > 0;
      if (byUs) await stayMail('stay_cancelled_by_us', mail(r), `cancel:${String(r.booking_id)}`, { amount: paid ? String(r.refund) : null, reason: String(r.reason ?? '') });
      else if (paid) await stayMail('stay_cancelled_paid', mail(r), `cancel:${String(r.booking_id)}`, { amount: Number(r.refund_cents) > 0 ? String(r.refund) : null });
      else if (typeof r.to === 'string') await queueMail(r.to, 'stay_request_cancelled', { name: r.name as string | null, number: String(r.number), listing: String(r.listing), checkIn: String(r.check_in), checkOut: String(r.check_out), guests: Number(r.guests), token: String(r.token), reply: String(r.reason ?? '') }, `cancel:${String(r.booking_id)}`);
      return;
    }
    case 'invoice_deposit_take': await takeDeposit(r); await moneyMailsNow(); return;
    case 'deposit_release': await releaseHold(r as unknown as Parameters<typeof releaseHold>[0]); return;
    case 'charge_decide': if (!r.waived && Number(r.capture_cents) > 0) await captureCharge(r as unknown as Parameters<typeof captureCharge>[0]); return;
    case 'id_review': if (!r.approved) await stayMail('guest_id_refused', r as unknown as MailRow, `idrefused:${String(r.booking_id)}:${Date.now()}`, { reason: (r.reason as string | null) ?? null }); return;
    case 'turnover_assign':
      if (typeof r.email === 'string') await staffNote([{ email: r.email }], `Turnover for you: ${String(r.listing)}`, `You have a turnover at ${String(r.listing)}, to be done by ${new Date(String(r.due_at)).toLocaleString('en-CA', { timeZone: 'America/Toronto', dateStyle: 'medium', timeStyle: 'short' })}.`, `/staff/turnovers/${String(r.id)}`, `turnover:${String(r.id)}:${r.email}`);
      return;
    case 'stay_move': await stayMail('stay_moved', mail(r), `moved:${String(r.booking_id)}:${Date.now()}`, { reason: String(r.reason ?? '') }); return;
    case 'owner_approve':
      await queueMail(String(r.email), 'owner_welcome', { name: r.name as string | null, url: `/account-link/${String(r.token)}?next=/owner` }, `welcome:${String(r.id)}`);
      return `/staff/owners/${String(r.id)}`;
    case 'supply_item': return decidedMail(r);
    case 'supply_business': return linkMail(r);
    case 'partner':
      await queueMail(String(r.email), 'partner_welcome', { name: r.name as string | null, portal: `/partners/portal/${String(r.id)}/${String(r.key)}`, link: `/r/${String(r.code)}` }, `partner_link:${String(r.id)}:${Date.now()}`);
      return;
    case 'refund_decide':
      if (r.approved) await sendRefund(r as unknown as Parameters<typeof sendRefund>[0], null);
      else if (typeof r.asker === 'string') await staffNote([{ email: r.asker }], `Refund on ${String(r.number)} declined`, `The refund of ${String(r.amount)} was declined by an Admin. ${str(p.reason)}`, '/staff/approvals', `refunddeclined:${str(p.id)}`);
      return;
    case 'chat_reply': if (typeof r.email === 'string') await queueMail(r.email, 'chat_reply_visitor', { name: r.name as string | null, body: str(p.body), page: '/' }, String(r.once)); return;
    // an answer to a lead by email: only the Sales agent sends it (app._agent_own lead_reply)
    case 'lead_reply': if (typeof r.email === 'string') await queueMail(r.email, 'lead_reply', { name: r.name as string | null, body: str(p.body) }, String(r.once)); return;
    case 'chat_close':
      if (typeof r.email === 'string') await queueMail(r.email, 'chat_transcript', { name: r.name as string | null, lines: r.messages as Array<[string, string]> }, `transcript:${String(r.id)}`);
      return '/staff/inbox';
    case 'photo_change': await removeFiles(unusedFiles(r)); return;
  }
}
