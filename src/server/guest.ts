import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { randomBytes } from 'node:crypto';
import { rpc } from '@/lib/db/repo';
import { currentLook } from './session';
import { deviceLabel, isDeviceId } from '@/lib/device';

// Guest accounts: this site's own sign-in by an emailed link (no password). The cookie holds a random session token;
// the database keeps only its hash and answers who it is on every request.
export const GUEST_COOKIE = '__Host-boook_guest';
/** This browser, known again at the next sign-in, so a sign-in on a new one can be told (0271). Random, and nothing else reads it. */
export const DEVICE_COOKIE = '__Host-boook_device';
export const deviceCookie = (value: string) => `${DEVICE_COOKIE}=${value}; Path=/; Max-Age=${400 * 86_400}; HttpOnly; Secure; SameSite=Lax`;
/** After a sign-in in a browser, whichever way: notes the browser, so a new one is told, and gives the id to keep in its cookie. Never stops the sign-in. */
export async function browserSeen(session: string, ua: string, had: string | undefined): Promise<string> {
  const device = isDeviceId(had) ? had : randomBytes(16).toString('hex');
  await rpc('account_device', { p_session: session, p_device: device, p_label: deviceLabel(ua) }).catch(() => console.error('the device of a sign-in could not be noted'));
  return device;
}
/** The visitor's chat (api/chat). Sign out removes it. */
export const CHAT_COOKIE = 'bk_chat';
export interface Guest { id: string; name: string | null; email: string; phone: string | null; kind: string; session: string; /** an Admin looks at this account: read only */ view?: boolean }
export const guestCookie = (value: string, maxAge = 30 * 86_400) => `${GUEST_COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;

export const currentGuest = cache(async (): Promise<Guest | null> => {
  // while an Admin looks at an account its look is the session: it reads, and the database refuses every change
  const look = await currentLook();
  if (look?.partner_id) return null;
  const session = look?.customer_id ? look.token : (await cookies()).get(GUEST_COOKIE)?.value;
  if (!session || !/^[a-f0-9]{64}$/.test(session)) return null;
  const me = await rpc<Omit<Guest, 'session'> | null>('account_me', { p_session: session }).catch(() => null);
  return me ? { ...me, session } : null;
});
export async function requireGuest(next = '/account'): Promise<Guest> {
  const g = await currentGuest();
  if (!g) redirect(`/account/sign-in?next=${encodeURIComponent(next)}`);
  return g;
}
