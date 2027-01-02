import 'server-only';
import { addressKey } from '@almash/kit/security';
import { normalisePhone } from '@almash/kit/track';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { CALL_TOKEN, callView, type CallPage, type CallView } from '@/lib/call-times';
import { clientIp, env } from './env';
import { queueMail } from './mail';

// Calls that an owner or a partner books from the set weekly hours (0283). The database keeps the hours, the times that
// are taken and every rule; this side reads the page for the site and the app, and sends the emails.
const rate = async (h: Headers) => addressKey(clientIp(h), env('VISITOR_SALT') ?? 'local');
export async function readCall(token: string): Promise<CallView | null> {
  const p = CALL_TOKEN.test(token) ? await rpc<CallPage | null>('call_page', { p_token: token }) : null;
  return p ? callView(p) : null;
}
type Done = { view: CallView } | { error: string };
const plainly = (e: unknown): Done => { if (e instanceof DbRefusal) return { error: e.message }; throw e; };
export async function bookCall(token: string, slot: string, phone: string, h: Headers): Promise<Done> {
  if (!CALL_TOKEN.test(token)) return { error: 'This link is not valid any more.' };
  const at = new Date(slot), number = phone.trim() ? normalisePhone(phone) : null;
  if (!slot || Number.isNaN(at.getTime())) return { error: 'Pick a time.' };
  if (phone.trim() && !number) return { error: 'That phone number does not look right. Please check it.' };
  try { return { view: callView(await rpc<CallPage>('call_book', { p_token: token, p_slot: at.toISOString(), p_phone: number, p_rate_key: await rate(h) })) }; } catch (e) { return plainly(e); }
}
export async function cancelCall(token: string, h: Headers): Promise<Done> {
  if (!CALL_TOKEN.test(token)) return { error: 'This link is not valid any more.' };
  try { return { view: callView(await rpc<CallPage>('call_cancel', { p_token: token, p_rate_key: await rate(h) })) }; } catch (e) { return plainly(e); }
}
/** Staff send the link from the lead. Cancelling sends nothing here: the tick writes to the person. */
export async function callLinkMail(r: Record<string, unknown>): Promise<void> {
  if (typeof r.token === 'string') await queueMail(String(r.to), 'call_link', { name: r.name as string | null, url: `/call/${r.token}` }, `call-link:${r.token}:${Date.now()}`);
}
const CODE = { booked: 'call_booked', reminder: 'call_reminder', cancelled: 'call_cancelled' } as const;
/** Every minute: the confirmation, the reminder and the cancellation of each booked call, once for each time. */
export async function sendCallMails(): Promise<{ queued: number }> {
  const due = await rpc<Array<{ id: string; kind: keyof typeof CODE; to: string; name: string | null; token: string; slot_at: string; minutes: number; phone: string | null; by: string | null; note: string | null; once: string }>>('call_mails');
  let failed = 0;
  for (const m of due) try {
    await queueMail(m.to, CODE[m.kind], { name: m.name, at: m.slot_at, minutes: m.minutes, phone: m.phone, byUs: m.by === 'staff', note: m.note, url: `/call/${m.token}` }, m.once);
    await rpc('call_mail_done', { p_id: m.id, p_kind: m.kind, p_slot: m.slot_at });
  } catch { failed++; }
  if (failed) throw new Error(`${failed} emails about booked calls could not be queued`);
  return { queued: due.length };
}
