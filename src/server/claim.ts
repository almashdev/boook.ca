import 'server-only';
import { cookies } from 'next/headers';
import { after } from 'next/server';
import { claimWords, type ClaimMail, type ClaimState, type ClaimView } from '@almash/kit/claim';
import { rpc } from '@/lib/db/repo';
import { removeFiles, saveUpload, UploadProblem } from './files';
import { queueMail } from './mail';

// A business takes over its page (platform REQ-112, kit claim). The database decides who may (0182). The steps have their own
// secret in a cookie that scripts cannot read: it opens the steps and nothing else, nobody is signed in before the last one.
const COOKIE = '__Host-boook_claim', KEY = /^[0-9a-f]{64}$/;
/** Hours the steps stay open on the website; the email always opens them again. */
export const STEP_HOURS = 336;
export const claimView = (token: string): Promise<ClaimView | null> => (KEY.test(token) ? rpc<ClaimView | null>('biz_claim_view', { p_token: token }) : Promise.resolve(null));
export const claimSteps = (session: string | null | undefined): Promise<ClaimState | null> => (session && KEY.test(session) ? rpc<ClaimState | null>('biz_claim_steps', { p_session: session }) : Promise.resolve(null));
export const claimCookie = async (): Promise<string | null> => (await cookies()).get(COOKIE)?.value ?? null;
export async function setClaimCookie(session: string | null): Promise<void> {
  const jar = await cookies();
  jar.set({ name: COOKIE, value: session ?? '', path: '/', maxAge: session ? STEP_HOURS * 3600 : 0, httpOnly: true, secure: true, sameSite: 'lax' });
}

export async function sendClaimMail(m: ClaimMail | null | undefined): Promise<void> {
  if (!m) return;
  const d = { name: m.name ?? null, business: m.business, place: m.place ?? null, url: `/claim/${m.token ?? ''}`, proven: m.proven === true, last: m.last === true, by: m.by ?? null };
  await (m.mail === 'link' ? queueMail(m.email, 'supply_claim_link', { ...d, claim: true }) : queueMail(m.email, m.mail === 'remind' ? 'supply_claim_reminder' : m.mail === 'refused' ? 'supply_claim_refused' : 'supply_claim_told', d));
}
/** After the answer is out, so the time it takes says nothing about whether an email went. */
export const later = (send: () => Promise<void>): void => after(() => send().catch(() => console.error('a claim email could not be queued')));
export const mailLater = (m: ClaimMail | null | undefined): void => { if (m) later(() => sendClaimMail(m)); };

/** "This is my business": the key a document is sent with. The email goes only to an address that is a proof by itself. */
export async function startClaim(p: { slug: string; email: string; name?: string }, rateKey: string | null): Promise<{ key: string }> {
  const r = await rpc<{ key: string; send: ClaimMail | null }>('biz_claim_start', { p: { ...p, rate_key: rateKey } });
  mailLater(r.send);
  return { key: r.key };
}
/** A document that shows whose business it is. The key is asked first: without a claim of its own nothing is stored. The answer is the same either way. */
export async function saveClaimDoc(key: string, file: File): Promise<void> {
  if (!KEY.test(key) || !(await rpc<string | null>('biz_claim_key', { p_key: key }))) return;
  const f = await saveUpload(file, 'claim', true);
  const r = await rpc<{ ok: boolean; drop?: string | null; full?: boolean }>('biz_claim_doc', { p: { key, doc: { key: f.key, type: f.content_type, bytes: f.bytes } } }).catch(() => ({ ok: false, drop: null, full: false }));
  const old = r.ok ? r.drop : f.key;
  if (old) await removeFiles([old]);
  if (r.full) throw new UploadProblem(claimWords('BOOOK').docFull);
}
/** The job: reminders of unfinished claims, and documents past their 30 days. */
export async function claimsDue(): Promise<void> {
  const d = await rpc<{ mails: ClaimMail[]; docs: string[] }>('biz_claim_due', {});
  await removeFiles(d.docs);
  let failed = 0;
  for (const m of d.mails) { try { await sendClaimMail(m); } catch { failed++; } }
  if (failed) throw new Error(`${failed} of ${d.mails.length} reminders of a claim could not be queued`);
}
