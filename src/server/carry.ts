import 'server-only';
import { LEAD_FORM_NAMES } from '@/features/leads/words';
import { rpc } from '@/lib/db/repo';
import { env, isProduction } from './env';
import { queueMail, unsubscribeUrl } from './mail';

// Emails at the right moment (0263, REQ-150). The database decides who and when, and remembers what was said; it writes the account notices
// itself. Only an email with a link to unsubscribe is made here.
export async function carryMoments(): Promise<Record<string, unknown>> {
  const r = await rpc<{ bad: string[] } & Record<string, unknown>>('carry_moments', {});
  saySo(r.bad);
  return r;
}
/** The database skips a row that fails and goes on; the job then counts as failed, so somebody reads why. */
function saySo(bad: string[]): void { if (bad.length) throw new Error(`${bad.length} skipped: ${bad[0]!.slice(0, 200)}`); }

/** Every quarter of an hour: fee changes, emails that failed, and "stay again" behind the switch of Greetings. Without the key that signs the link to unsubscribe nothing is asked. */
export async function carryRounds(): Promise<{ lost: number; again: number }> {
  const r = await rpc<{ lost: number; bad: string[]; again: Array<{ to: string; id: string; title: string; path: string; address: string }> }>('carry_rounds', { p_mail: !isProduction() || !!env('LINK_SIGNING_KEY') });
  for (const m of r.again) await queueMail(m.to, 'stay_again', { place: m.title, url: m.path, address: m.address }, `again:${m.id}`, unsubscribeUrl(m.to)).catch(() => console.error('a stay again email could not be queued'));
  saySo(r.bad);
  return { lost: r.lost, again: r.again.length };
}

/** The leads staff picked from the list of people who went quiet. */
export async function sendFollowUps(r: Record<string, unknown>): Promise<void> {
  for (const m of (r.sent ?? []) as Array<{ to: string; id: string; form: string; address: string }>) await queueMail(m.to, 'lead_follow_up', { form: LEAD_FORM_NAMES[m.form] ?? 'request', address: m.address }, `quiet:${m.id}`, unsubscribeUrl(m.to)).catch(() => console.error('a follow-up email could not be queued'));
}
