import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { resendSender, runOutbox, sesConfig, sesSender, type OutboxRow, type Senders } from '@almash/kit/email';
import { rpc } from '@/lib/db/repo';
import { render, type Code, TEMPLATES } from '../../emails/src/templates';
import { env, origin } from './env';
import { settings } from './public';

// Every email is rendered in BOOOK's own theme (emails/) and queued in the database outbox; the minute tick sends:
// SES first, Resend as the fallback. Nothing is sent from a request. The template code travels with the row, so a staff
// email to an Admin passes the Admin's gate (0057: at once, the 07:00 daily email, or off).
/** `once`: a key for the moment ("offer:<id>:sent"); the same moment is mailed one time however often it is queued. */
export async function queueMail<K extends Code>(to: string, code: K, data: Parameters<(typeof TEMPLATES)[K]>[0], once?: string): Promise<void> {
  const s = await settings();
  const m = render(code, data, { origin: origin(), contactEmail: s.contact_email, replyPromise: s.reply_promise, unsubscribeUrl: null });
  if (once) await rpc('outbox_queue_once', { p_key: `${code}:${once}:${to.toLowerCase()}`, p_to: to, p_subject: m.subject, p_html: m.html, p_text: m.text, p_category: m.category, p_template: code });
  else await rpc('outbox_queue', { p_to: to, p_subject: m.subject, p_html: m.html, p_text: m.text, p_category: m.category, p_template: code });
}

const sign = (email: string): string => createHmac('sha256', env('LINK_SIGNING_KEY') ?? '').update(`unsubscribe|${email.toLowerCase()}`).digest('base64url');
export const unsubscribeUrl = (email: string): string => `${origin()}/api/unsubscribe?e=${encodeURIComponent(email.toLowerCase())}&t=${sign(email)}`;
export function unsubscribeValid(email: string, token: string): boolean {
  if (!env('LINK_SIGNING_KEY')) return false;
  const a = Buffer.from(sign(email)), b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

interface Due { rows: OutboxRow[]; suppressed: string[]; unsubscribed: string[]; ses_today: number; resend_today: number; ses_cap: number; resend_cap: number; quiet: { from: number; until: number } }
export async function sendOutbox(): Promise<{ due: number; sent: number }> {
  const due = await rpc<Due>('outbox_due', { p_limit: 50 });
  if (!due.rows.length) return { due: 0, sent: 0 };
  const ses = sesConfig(env), resend = env('RESEND_API_KEY');
  const senders: Senders = { ...(ses ? { ses: sesSender(ses) } : {}), ...(resend ? { resend: resendSender(resend) } : {}) };
  const s = await settings();
  const outcomes = await runOutbox(due.rows, env('EMAIL_FROM') ?? `BOOOK <${s.contact_email}>`, senders, {
    now: Date.now(), suppressed: new Set(due.suppressed), unsubscribed: new Set(due.unsubscribed ?? []),
    // stay, payment and account mail goes through SES; Resend takes it only while SES is not set up yet. Marketing is Resend only.
    transactionalFallback: !ses, sesUsedToday: due.ses_today, sesDailyCap: due.ses_cap, sesEnabled: !!ses,
    resendUsedToday: due.resend_today, resendDailyCap: due.resend_cap, quiet: { ...due.quiet, offsetMinutes: -300 }
  });
  await rpc('outbox_result', { p: outcomes });
  return { due: due.rows.length, sent: outcomes.filter((o) => o.status === 'sent').length };
}
