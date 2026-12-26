import 'server-only';
import { rpc } from '@/lib/db/repo';
import { removeFiles } from './files';
import { queueMail } from './mail';
import { adapterFor, staffNote, stayMail, type MailRow } from './stays';
import { captureChecked } from '@almash/kit/payments';

// R3 operations on the server side: the database decides (turnovers, charges, late check-out, guest ID) and hands back
// what to email or what to do at the payment provider and in the file store.

type OpsMail = MailRow & { mail: 'late_check_out_notice' | 'late_check_out_fee' | 'guest_id_needed' | 'guest_id_refused'; fee?: string | null; amount?: string };
/** Late check-out notices and fee, ID reminders, turnover deadlines and late turnovers (minute tick). */
export async function operationsMoments(): Promise<{ mails: number }> {
  const r = await rpc<{ mails: OpsMail[] }>('tick_operations');
  for (const m of r.mails) {
    if (m.mail === 'late_check_out_notice') await stayMail('late_check_out_notice', m, `late:${m.booking_id}`, { amount: m.fee ?? null });
    else if (m.mail === 'late_check_out_fee') await stayMail('late_check_out_fee', m, `latefee:${m.booking_id}`, { amount: m.amount ?? null });
    else if (m.mail === 'guest_id_refused') await stayMail('guest_id_refused', m, `idagain:${m.booking_id}`);   // a day later, the same exact fix once more
    else await stayMail('guest_id_needed', m, `idneeded:${m.booking_id}`);
  }
  return { mails: r.mails.length };
}

/** The turnovers nobody was chosen for go to the first choice (an Admin sets it on the crew plan), told in one email (minute tick). */
export async function firstCrew(): Promise<{ given: number }> {
  const r = await rpc<{ email?: string; jobs: Array<{ id: string; listing: string; due_at: string }> }>('first_crew_run'), n = r.jobs.length;
  if (n && r.email) {
    const by = (at: string) => new Date(at).toLocaleString('en-CA', { timeZone: 'America/Toronto', dateStyle: 'medium', timeStyle: 'short' }), one = n === 1 ? r.jobs[0]! : null;
    await staffNote([{ email: r.email }], one ? `Turnover for you: ${one.listing}` : `${n} turnovers for you`, one ? `You have a turnover at ${one.listing}, to be done by ${by(one.due_at)}.` : `You have ${n} turnovers: ${r.jobs.map((j) => `${j.listing} by ${by(j.due_at)}`).join('; ')}.`,
      one ? `/staff/turnovers/${one.id}` : '/staff/crew-plan', `turnovers:${r.jobs[0]!.id}:${Date.now()}`);
  }
  return { given: n };
}

/** A stay that starts soon and is not ready, a guest at the door, what nobody recorded and a deposit that waits to be read:
 *  To dos that open, alert and close by themselves (minute tick). */
export const watchStays = () => rpc<Record<string, unknown>>('tick_watch');

/** Guest ID photos past their keeping time: deleted from the store, then marked in the database. */
export async function purgeIds(): Promise<{ purged: number }> {
  const due = await rpc<Array<{ id: string; key: string }>>('id_purge_due', { p_limit: 50 });
  if (!due.length) return { purged: 0 };
  await removeFiles(due.map((d) => d.key));
  await rpc('files_purged', { p_ids: due.map((d) => d.id) });
  return { purged: due.length };
}

/** After Finance decides to take a charge from the hold: capture that part at the provider (the rest is let go), then
 *  email the guest. The database has already recorded it; a provider refusal alerts Finance and sends no email. */
export async function captureCharge(r: MailRow & { provider: string; payment_intent: string | null; capture_cents: number; amount: string; reason: string; charge_id: string }): Promise<void> {
  const adapter = adapterFor(r.provider);
  if (adapter && r.payment_intent && r.capture_cents > 0) {
    // r44 port (kit 0.1.4 captureChecked): a refused capture asks the provider first; one already captured is never a failure
    try { await captureChecked(adapter, r.payment_intent, `capture:${r.charge_id}`, r.capture_cents); }
    catch {
      console.error('a deposit capture was refused by the payment provider');
      await rpc('alert_raise', { p_rule: 'payment_failed', p_title: `Deposit capture failed on ${r.number}`, p_body: 'The payment provider refused the capture. Check the hold in the provider and record what happened.',
        p_url: `/staff/requests/${r.booking_id}`, p_ref: `capfail:${r.charge_id}` }).catch(() => undefined);
      return;
    }
  }
  await stayMail('deposit_charge', r, `charge:${r.charge_id}`, { amount: r.amount, reason: r.reason });
}

/** Review asks and reminders, maintenance coming due, idle chats closed (every 5 minutes). Notices go out with the
 *  notices job; a visitor whose chat closed and who left an email gets the transcript here. */
export async function guestOps(): Promise<{ review_asks: number; transcripts: number }> {
  const r = await rpc<{ review_asks: number; transcripts: Array<{ id: string; email: string; name: string | null; messages: Array<[string, string]> }> }>('tick_guest_ops');
  for (const t of r.transcripts) await queueMail(t.email, 'chat_transcript', { name: t.name, lines: t.messages }, `transcript:${t.id}`).catch(() => console.error(`chat ${t.id}: transcript not queued`));
  return { review_asks: r.review_asks, transcripts: r.transcripts.length };
}
