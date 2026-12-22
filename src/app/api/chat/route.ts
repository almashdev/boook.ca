import { pageField } from '@almash/kit/track';
import { createHash, randomBytes } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { env } from '@/server/env';
import { visitorKey } from '@/server/visitor';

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
  try {
    return json(await rpc('visitor_chat_send', { p_key: keyOf(raw), p_rate_key: (await visitorKey(await headers())) ?? keyOf(raw), p: { body: str(b.body, 2000), name: str(b.name, 120), email: str(b.email, 200), page: pageField(b.page) ?? '' } }));
  } catch (e) {
    if (e instanceof DbRefusal) return json({ error: e.message }, 422);
    throw e;
  }
}
