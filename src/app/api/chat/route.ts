import { pageField } from '@almash/kit/track';
import { createHash, randomBytes } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { siteAnswer } from '@almash/kit/chat';
import { chatAnswer, forPerson, type ChatFacts } from '@/features/site/chat-answers';
import { boookChat } from '@/features/site/chat-brand';
import { env } from '@/server/env';
import { listingPage, settings } from '@/server/public';
import { siteAi } from '@/server/site-ai';
import { visitorKey, visitorWithin } from '@/server/visitor';

export const dynamic = 'force-dynamic';
// The site chat for visitors. A random device cookie keeps one conversation together (set only when the visitor sends a
// message); the database stores a salted hash of it, never the cookie. Staff answer from Inbox.
const COOKIE = 'bk_chat';
const keyOf = (raw: string) => createHash('sha256').update(`${env('VISITOR_SALT') ?? 'local'}|chat|${raw}`).digest('hex');
const json = (b: unknown, status = 200) => Response.json(b, { status, headers: { 'cache-control': 'no-store' } });

export async function GET(): Promise<Response> {
  const raw = (await cookies()).get(COOKIE)?.value;
  return json(await rpc('visitor_chat_read', { p_key: raw && /^[a-f0-9]{48}$/.test(raw) ? keyOf(raw) : null }));
}
export async function POST(req: Request): Promise<Response> {
  const b = (await req.json().catch(() => null)) as { body?: unknown; name?: unknown; email?: unknown; page?: unknown } | null;
  if (!b || typeof b.body !== 'string') return json({ error: 'Type your message.' }, 400);
  const jar = await cookies();
  let raw = jar.get(COOKIE)?.value;
  if (!raw || !/^[a-f0-9]{48}$/.test(raw)) {
    raw = randomBytes(24).toString('hex');
    jar.set({ name: COOKIE, value: raw, path: '/', maxAge: 60 * 60 * 24 * 30, httpOnly: true, secure: true, sameSite: 'lax' });
  }
  const str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
  const page = pageField(b.page) ?? '', body = str(b.body, 2000);
  // a common question is answered at once from the settings and the place on the page (chat-answers.ts), then by the website's AI
  // from our own facts (REQ-142); the rest waits for an agent or a person
  const [s, place] = await Promise.all([settings(), listingPage(/^\/book\/([a-z0-9-]+)$/.exec(page)?.[1] ?? '').catch(() => null)]);
  const facts: ChatFacts = { checkIn: s.check_in_time, checkOut: s.check_out_time, tiers: s.cancellation_tiers, feeTiers: s.fee_tiers, place };
  const auto = chatAnswer(body, facts) ?? await aiAnswer(keyOf(raw), body, boookChat(facts, s));
  try {
    return json(await rpc('visitor_chat_send', { p_key: keyOf(raw), p_rate_key: (await visitorKey(await headers())) ?? keyOf(raw), p: { body, name: str(b.name, 120), email: str(b.email, 200), page, auto } }));
  } catch (e) {
    if (e instanceof DbRefusal) return json({ error: e.message }, 422);
    throw e;
  }
}
/** The website's AI, only while no person has written in this chat and the message before this one was answered. */
async function aiAnswer(key: string, text: string, brand: ReturnType<typeof boookChat>): Promise<string | null> {
  const ai = siteAi();
  if (!ai || !text.trim() || forPerson(text)) return null;
  const { messages = [] } = await rpc<{ messages?: Array<{ author: 'guest' | 'staff' | 'system'; body: string }> }>('visitor_chat_read', { p_key: key }).catch(() => ({ messages: undefined }));
  if (messages.some((m) => m.author === 'staff') || messages.at(-1)?.author === 'guest' || !(await visitorWithin('site-ai', 20, '1 hour'))) return null;
  const history = messages.slice(-8).map((m) => ({ sender: m.author === 'guest' ? 'visitor' as const : 'ai' as const, body: m.body }));
  return (await siteAnswer(brand, { ...ai, timeoutMs: 9000 }, { text, history, waits: true }))?.reply ?? null;
}
