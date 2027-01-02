import 'server-only';
import { inboxAction } from '@almash/kit/inbox';
import { passMailOn } from '@almash/kit/mail-in';
import { mayOpen } from '@/features/portal/nav';
import { DbRefusal } from '@/lib/db/repo';
import { investorDeps } from './investor';
import { queueMail } from './mail';
import { door, type Staff } from './session';

/** The subject of a first email from the inbox. */
export const INBOX_SUBJECT = 'Your message to BOOOK';
type Left = { mail?: { email: string; name: string | null; once: string } };

/** One change in the inbox. An answer in the chat also goes by email when the visitor left the page: the database says to whom, and once.
 *  A copy that could not be queued is said under the answer (chat_message.mail_key), on the site and in the app: the answer itself stands. */
export async function inboxDo(staff: Staff, p: Record<string, unknown>): Promise<Record<string, unknown>> {
  const { mail, ...said } = await door<Left & Record<string, unknown>>(staff, 'staff_do', 'inbox', p);
  if (mail) await queueMail(mail.email, 'chat_reply_visitor', { name: mail.name, body: String(p.body ?? ''), page: '/' }, mail.once).catch(() => console.error('the email of a chat answer could not be queued'));
  return said;
}
/** One request to the inbox (0275, kit inbox), from the website and from the app: the database decides what this person sees and may do. */
export const staffInbox = async (staff: Staff, body: Record<string, unknown>): Promise<Record<string, unknown>> =>
  inboxAction({
    by: staff.id, refusal: (e) => (e instanceof DbRefusal ? e.message : null),
    read: (p) => door(staff, 'staff_read', 'inbox', p), act: (p) => inboxDo(staff, p),
    email: { brand: investorDeps().brand, from: body.action === 'email' ? (await door<string | null>(staff, 'staff_read', 'inbox', { what: 'me' })) ?? '' : '', send: (p) => door(staff, 'staff_do', 'lead_email', p) }
  }, body);
/** "This is a customer" on an email that was set aside: it is handled as if it had just come in. The answer is its lead. */
export const mailPassedOn = (staff: Staff, id: string): Promise<string> => passMailOn((p) => door(staff, 'staff_do', 'mail_customer', p), id);
/** Whether the inbox has this conversation for this person, so a page offers only a link that opens. */
export const inboxHas = async (staff: Staff, c: string): Promise<boolean> => mayOpen(staff.role, '/staff/inbox') ? door<boolean>(staff, 'staff_read', 'inbox', { what: 'has', c }).catch(() => false) : false;
/** How many people wait for an answer, for the menu; 0 when it cannot be read, so no page waits on it. */
export const inboxWaits = async (staff: Staff): Promise<number> => mayOpen(staff.role, '/staff/inbox') ? door<number>(staff, 'staff_read', 'inbox_count').catch(() => 0) : 0;
