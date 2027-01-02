import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { runOutbox, sesConfig, sesSender, type OutboxRow, type Senders } from '@almash/kit/email';
import { rpc } from '@/lib/db/repo';
import { render, type Code, TEMPLATES } from '../../emails/src/templates';
import { env, origin } from './env';
import { settings } from './public';
import { torontoOffset } from '@/lib/toronto-day';
import { mailKey } from '@/lib/mail-key';
import { withFiles, type MailFile } from '@/lib/mail-files';

// Every email is rendered in BOOOK's own theme (emails/) and queued in the database outbox; the minute tick sends:
// Amazon SES only. Nothing is sent from a request. The template code travels with the row, so a staff
// email to an Admin passes the Admin's gate (0057: at once, the 07:00 daily email, or off).
export async function renderMail<K extends Code>(code: K, data: Parameters<(typeof TEMPLATES)[K]>[0], unsubscribe: string | null = null) {
  const s = await settings();
  return render(code, data, { origin: origin(), contactEmail: s.contact_email, replyPromise: s.reply_promise, unsubscribeUrl: unsubscribe });
}
/** `once`: a key for the moment ("offer:<id>:sent"); the same moment is mailed one time however often it is queued.
 *  `unsubscribe`: the person's one-click link, on every marketing email. */
export async function queueMail<K extends Code>(to: string, code: K, data: Parameters<(typeof TEMPLATES)[K]>[0], once?: string, unsubscribe: string | null = null): Promise<void> {
  const m = await renderMail(code, data, unsubscribe);
  if (once) await rpc('outbox_queue_once', { p_key: mailKey(code, once, to), p_to: to, p_subject: m.subject, p_html: m.html, p_text: m.text, p_category: m.category, p_unsubscribe_url: unsubscribe, p_template: code });
  else await rpc('outbox_queue', { p_to: to, p_subject: m.subject, p_html: m.html, p_text: m.text, p_category: m.category, p_unsubscribe_url: unsubscribe, p_template: code });
}

/** One click in a date alert email stops them all (app.date_watch_stop). */
export const stopDatesUrl = (token: string): string => `/api/date-watch/stop?t=${token}`;
const sign = (email: string): string => createHmac('sha256', env('LINK_SIGNING_KEY') ?? '').update(`unsubscribe|${email.toLowerCase()}`).digest('base64url');
export const unsubscribeUrl = (email: string): string => `${origin()}/api/unsubscribe?e=${encodeURIComponent(email.toLowerCase())}&t=${sign(email)}`;
export function unsubscribeValid(email: string, token: string): boolean {
  if (!env('LINK_SIGNING_KEY')) return false;
  const a = Buffer.from(sign(email)), b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

// Emails to businesses that have no account yet leave from their own address on its own subdomain (REQ-119); an answer comes to our desk.
const LISTING_MAIL: ReadonlySet<string | null | undefined> = new Set<Code>(['supply_invite', 'supply_ask_open']);
interface Due { rows: Array<OutboxRow & { template?: string | null; attachments?: MailFile[] | null }>; suppressed: string[]; unsubscribed: string[]; ses_today: number; resend_today: number; ses_cap: number; resend_cap: number; quiet: { from: number; until: number } }
export async function sendOutbox(): Promise<{ due: number; sent: number }> {
  const due = await rpc<Due>('outbox_due', { p_limit: 50 });
  if (!due.rows.length) return { due: 0, sent: 0 };
  const ses = sesConfig(env);
  const senders: Senders = ses ? { ses: sesSender(ses) } : {};
  const s = await settings();
  const from = env('EMAIL_FROM') ?? `BOOOK <${s.contact_email}>`, options = {
    now: Date.now(), suppressed: new Set(due.suppressed), unsubscribed: new Set(due.unsubscribed ?? []),
    sesUsedToday: due.ses_today, sesDailyCap: due.ses_cap, sesEnabled: !!ses,
    quiet: { ...due.quiet, offsetMinutes: torontoOffset() }
  };
  const outcomes = await runOutbox(due.rows.filter((r) => !LISTING_MAIL.has(r.template) && !r.attachments?.length), from, senders, options);
  // the kit's runner knows no files: an email with one goes by itself, through a sender that adds it
  for (const r of due.rows.filter((x) => x.attachments?.length)) outcomes.push(...await runOutbox([r], from, withFiles(senders, r.attachments!), { ...options, sesUsedToday: due.ses_today + outcomes.filter((o) => o.status === 'sent').length }));
  // the first part counts against the day's cap before the second starts
  const listing = due.rows.filter((r) => LISTING_MAIL.has(r.template)).map((r) => ({ ...r, replyTo: s.contact_email }));
  if (listing.length) outcomes.push(...await runOutbox(listing, (await rpc<string | null>('setting_text', { p_key: 'supply_mail_from' })) ?? from, senders, { ...options, sesUsedToday: due.ses_today + outcomes.filter((o) => o.status === 'sent').length }));
  await rpc('outbox_result', { p: outcomes });
  return { due: due.rows.length, sent: outcomes.filter((o) => o.status === 'sent').length };
}
