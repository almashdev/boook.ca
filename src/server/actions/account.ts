'use server';

import { redirect } from './go';
import { safeNext } from '@almash/kit/security';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { cookies } from 'next/headers';
import { foldEmail } from '@/features/mobile/contract';
import { askEmailChange } from '../email-change';
import { DEVICE_COOKIE, requireGuest } from '../guest';

// The account-wide pieces: the terms pop-up, inline data fixes and notification choices. The database decides.
const s = (f: FormData, k: string) => { const v = f.get(k); return typeof v === 'string' ? v.trim() : ''; };
const done = (back: string, q: string): never => redirect(`${back}${back.includes('?') ? '&' : '?'}${q}`);
async function go(f: FormData, fallback: string, call: (session: string) => Promise<unknown>): Promise<never> {
  const back = safeNext(s(f, 'back'), fallback);
  const g = await requireGuest(back);
  try { await call(g.session); } catch (e) { if (e instanceof DbRefusal) done(back, `error=${encodeURIComponent(e.message)}`); throw e; }
  return done(back, 'ok=1');
}
export async function termsAck(f: FormData) { return go(f, '/account', (session) => rpc('account_terms_ack', { p_session: session, p_id: Number(s(f, 'id')) })); }
export async function accountFix(f: FormData) { return go(f, '/account', (session) => rpc('account_fix', { p_session: session, p: { fix: s(f, 'fix'), value: s(f, 'value') } })); }
/** Every other device of this person is signed out; this one stays. */
export async function otherDevicesOut(f: FormData) { const device = (await cookies()).get(DEVICE_COOKIE)?.value ?? null; return go(f, '/account/profile', (session) => rpc('account_end_others', { p_session: session, p_device: device })); }
/** Another sign-in email: proof from both addresses first (0291). */
export async function emailAsk(f: FormData) { return go(f, '/account/profile', (session) => askEmailChange(session, foldEmail(s(f, 'email')))); }
export async function emailConfirm(f: FormData) {
  const t = s(f, 'token'), at = `/account-email/${/^[a-f0-9]{64}$/.test(t) ? t : 'ended'}`;
  let r: { state: 'wait' | 'done' | 'merge'; left?: 'old' | 'new' };
  try { r = await rpc('email_change_confirm', { p_token: t }); } catch (e) { if (e instanceof DbRefusal) done(at, `error=${encodeURIComponent(e.message)}`); throw e; }
  return done(at, `state=${r.state === 'wait' ? `wait_${r.left}` : r.state}`);
}
export async function notifySave(f: FormData) {
  const types: Record<string, { email: boolean; push: boolean; text: boolean }> = {};
  for (const code of f.getAll('type').map(String).filter((c) => /^[a-z]{3,20}$/.test(c))) types[code] = { email: f.get(`${code}:email`) === 'on', push: f.get(`${code}:push`) === 'on', text: f.get(`${code}:text`) === 'on' };
  return go(f, '/account/notifications', (session) => rpc('account_notify_save', { p_session: session, p: { frequency: s(f, 'frequency'), quiet_on: f.get('quiet_on') === 'on', quiet_from: s(f, 'quiet_from'), quiet_until: s(f, 'quiet_until'), types } }));
}
