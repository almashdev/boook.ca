import { pageField } from '@almash/kit/track';
import { randomBytes } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { DbRefusal } from '@/lib/db/repo';
import { chatKey, readChat, sayInChat } from '@/server/site-chat';
import { CHAT_COOKIE as COOKIE, currentGuest } from '@/server/guest';
import { chatPerson } from '@/features/site/chat-person';

export const dynamic = 'force-dynamic';
// The site chat for visitors (src/server/site-chat.ts). A random device cookie keeps one conversation together (set only when the
// visitor sends a message).
const json = (b: unknown, status = 200) => Response.json(b, { status, headers: { 'cache-control': 'no-store' } });

export async function GET(): Promise<Response> {
  const raw = (await cookies()).get(COOKIE)?.value;
  const me = await currentGuest();
  return json({ ...await readChat(raw && /^[a-f0-9]{48}$/.test(raw) ? chatKey(raw) : null, me?.view ? null : me?.id ?? null), known: !!me });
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
  try {
    const me = await currentGuest();
    return json({ ...await sayInChat(chatKey(raw), await headers(), { body: str(b.body, 2000), ...chatPerson({ name: str(b.name, 120), email: str(b.email, 200) }, me), page: pageField(b.page) ?? '', customer: me?.id ?? null }), known: !!me });
  } catch (e) {
    if (e instanceof DbRefusal) return json({ error: e.message }, 422);
    throw e;
  }
}
