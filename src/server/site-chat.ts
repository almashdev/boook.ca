import 'server-only';
import { createHash } from 'node:crypto';
import { answerEach, REST, siteAnswer } from '@almash/kit/chat';
import { rpc } from '@/lib/db/repo';
import { chatAnswer, forPerson, notAgain, turnsOf, type ChatFacts } from '@/features/site/chat-answers';
import { boookChat } from '@/features/site/chat-brand';
import { env } from './env';
import { listingPage, settings, siteKnown } from './public';
import { siteAi } from './site-ai';
import { visitorKey, visitorWithin } from './visitor';

// One message of a visitor, from the website's box (/api/chat) or the phone app (/api/m/v1/chat). The visitor's device keeps the
// secret of the conversation; the database stores a salted hash of it, never the secret. Staff answer from Inbox.
export interface VisitorChat { on: boolean; status?: string | null; name?: string | null; email?: string | null; messages: Array<{ id: number; author: 'guest' | 'staff' | 'system'; body: string; at: string; by: string | null }> }
export const chatKey = (secret: string) => createHash('sha256').update(`${env('VISITOR_SALT') ?? 'local'}|chat|${secret}`).digest('hex');
/** Who reads or writes: the id of the signed-in guest, or null. A guest's chat opens for that guest only, whoever holds the device (0271). */
export const readChat = (key: string | null, who: string | null) => rpc<VisitorChat>('visitor_chat_read', { p_key: key, p_customer: who });
const sendChat = async (key: string, h: Headers, p: Record<string, unknown>) => rpc<VisitorChat>('visitor_chat_send', { p_key: key, p_rate_key: (await visitorKey(h)) ?? key, p });

/** Read once for a message, however many questions it holds. */
const once = <T>(read: () => Promise<T>): (() => Promise<T>) => { let p: Promise<T> | undefined; return () => (p ??= read()); };

/** A common question is answered at once from the settings and the place on the page (chat-answers.ts), then by the website's AI from
 *  our own facts (REQ-142); the rest waits for an agent or a person. A refusal of the database is thrown (DbRefusal). */
export async function sayInChat(key: string, h: Headers, m: { body: string; name: string; email: string; page: string; customer: string | null }): Promise<VisitorChat> {
  const [s, known, place] = await Promise.all([settings(), siteKnown(), listingPage(/^\/book\/([a-z0-9-]+)$/.exec(m.page)?.[1] ?? '').catch(() => null)]);
  const facts: ChatFacts = { checkIn: s.check_in_time, checkOut: s.check_out_time, tiers: s.cancellation_tiers, feeTiers: s.fee_tiers, place };
  if (forPerson(m.body)) return sendChat(key, h, { ...m, auto: null });
  // each question of the message counts: what nobody answered yet waits for an agent, under the answers we have
  const talk = once(() => readChat(key, m.customer).then((c) => c.messages ?? []).catch(() => null)), ask = aiAsk(talk, boookChat(facts, s, known));
  // asked again: the same ready answer did not help, so the next step answers (REQ-150)
  const ready = async (q: string) => { const a = chatAnswer(q, facts); return a && notAgain(turnsOf(await talk() ?? []), a); };
  const { reply, open } = await answerEach(m.body, async (q, whole) => await ready(q) ?? await ask(q, whole));
  return sendChat(key, h, { ...m, auto: reply && open.length ? `${reply}\n\n${REST}` : reply, open: open.length > 0 });
}
/** Where the answer may also go. It stands in the chat as the visitor's words, so the team sees it too. */
export const leaveEmail = (key: string, h: Headers, email: string, page: string, customer: string | null) =>
  sendChat(key, h, { body: `My email is ${email}`, email, page, customer, auto: 'Thank you. An answer from our team now also comes to you by email.' });

/** The website's AI for one question of a message, only while no person has written in this chat and the message before this one was answered. */
function aiAsk(talk: () => Promise<VisitorChat['messages'] | null>, brand: ReturnType<typeof boookChat>): (text: string, whole: string) => Promise<string | null> {
  const ai = siteAi(), end = Date.now() + 12_000;
  const read = once(async () => {
    const messages = await talk() ?? [];
    return messages.some((m) => m.author === 'staff') || messages.at(-1)?.author === 'guest' || !(await visitorWithin('site-ai', 20, '1 hour')) ? null : messages;
  });
  return async (text, whole) => {
    const messages = ai && text.trim() && Date.now() < end ? await read() : null;
    if (!ai || !messages) return null;
    const history = turnsOf(messages.slice(-8));
    return (await siteAnswer(brand, { ...ai, timeoutMs: Math.max(1, Math.min(9000, end - Date.now())) }, { text, whole, history, waits: true }))?.reply ?? null;
  };
}
