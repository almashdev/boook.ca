'use server';

import { cookies, headers } from 'next/headers';
import { claimWords, type ClaimAnswer, type ClaimMail } from '@almash/kit/claim';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { claimCookie, claimSteps, mailLater, setClaimCookie, STEP_HOURS } from '../claim';
import { browserSeen, DEVICE_COOKIE, GUEST_COOKIE } from '../guest';
import { visitorWithin, visitorRate } from '../visitor';

// Claim a business on the website: open the link, the steps, a new link, stop. The form that asks for the link is sent
// with the other public forms (src/server/capture.ts); the app has the same steps in src/server/mobile/listings.ts.
const W = claimWords('BOOOK');
const s = (f: FormData, k: string, max = 200) => { const v = f.get(k); return typeof v === 'string' ? v.trim().slice(0, max) : ''; };
const said = (e: unknown): ClaimAnswer => { if (e instanceof DbRefusal) return { ok: false, message: e.message }; throw e; };
const TOO_MANY: ClaimAnswer = { ok: false, message: 'Too many tries. Wait a few minutes.' };

export async function claimEnter(f: FormData): Promise<ClaimAnswer> {
  if (!(await visitorWithin('claim', 20, '15 minutes'))) return TOO_MANY;
  try {
    const r = await rpc<{ ok: boolean; check?: boolean; session?: string }>('biz_claim_enter', { p: { token: s(f, 'token'), hours: STEP_HOURS } });
    if (!r.session) return { ok: true, message: r.check ? W.check : W.taken };
    await setClaimCookie(r.session);
    return { ok: true, go: '/claim/setup' };
  } catch (e) { return said(e); }
}
export async function claimAgain(f: FormData): Promise<ClaimAnswer> {
  if (!(await visitorWithin('claim', 20, '15 minutes'))) return TOO_MANY;
  try {
    mailLater((await rpc<{ send: ClaimMail | null }>('biz_claim_again', { p: { token: s(f, 'token'), rate_key: await visitorRate() } })).send);
    return { ok: true, message: W.againDone };
  } catch (e) { return said(e); }
}
export async function claimStop(f: FormData): Promise<ClaimAnswer> {
  if (!(await visitorWithin('claim', 20, '15 minutes'))) return TOO_MANY;
  await rpc('biz_claim_stop', { p_token: s(f, 'token') });
  return { ok: true, message: W.stopped };
}
export async function claimSave(f: FormData): Promise<ClaimAnswer> {
  if (!(await visitorWithin('claim-step', 40, '15 minutes'))) return TOO_MANY;
  const session = await claimCookie();
  if (!(await claimSteps(session))) return { ok: false, message: 'These steps are closed. Open the link in our email again.' };
  try {
    const ua = (await headers()).get('user-agent') ?? '', app = ua.includes('BoookApp/');
    const r = await rpc<{ done: boolean; session?: string; tell?: ClaimMail | null }>('supply_claim_save', { p: { session, via: app ? 'app' : 'web', step: s(f, 'step', 20), name: s(f, 'name', 80), business: s(f, 'business', 120), phone: s(f, 'phone', 40), about: s(f, 'about', 1000), agree: f.get('agree') === 'on', signed: s(f, 'signed', 80), sha256: s(f, 'sha256') } });
    if (!r.done) return { ok: true, go: '/claim/setup' };
    mailLater(r.tell);
    const jar = await cookies(), device = await browserSeen(r.session!, ua, jar.get(DEVICE_COOKIE)?.value);
    jar.set({ name: DEVICE_COOKIE, value: device, path: '/', maxAge: 400 * 86_400, httpOnly: true, secure: true, sameSite: 'lax' });
    jar.set({ name: GUEST_COOKIE, value: r.session!, path: '/', maxAge: 30 * 86_400, httpOnly: true, secure: true, sameSite: 'lax' });
    await setClaimCookie(null);
    return { ok: true, go: '/account/listings?claimed=1' };
  } catch (e) { return said(e); }
}
