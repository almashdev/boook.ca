import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { airwallexPayoutsApi, connectOnboarding, connectRefresh, queueManualPayouts, runAirwallexPayouts, runPayouts, type AirwallexPayoutsApi, type FakePayments, type PaymentsDb } from '@almash/kit/payments';
import { decryptField, fieldKeysFromEnv } from '@almash/kit/security';
import { FakeTextGateway, hubGateway, type TextJob } from '@/integrations/hub-text';
import { rpc } from '@/lib/db/repo';
import type { DbFn } from '@/lib/db/types';
import { NOTICE_CODES, type Code } from '../../emails/src/templates';
import { env, isProduction, origin } from './env';
import { currentGuest, requireGuest, type Guest } from './guest';
import { queueMail } from './mail';
import { queuePush } from './push';
import { hubPost } from './sso';
import { payments, staffNote } from './stays';

// Property owners and referral partners. Every notice is written by the database where the moment happens (app.notice):
// it is kept in the person's account (Updates), emailed in BOOOK's theme by the minute tick, sent to the store app as an
// alert, and, only when urgent, texted through the hub's shared line. Money out goes through the kit's payout queue.

// ---------------------------------------------------------------- the owner account
export interface OwnerHome { id: string; name: string | null; email: string; phone: string | null; company: string | null; status: string; fee_pct: number; fee_words: string;
  properties: Array<{ id: string; title: string; status: string; review: string; review_note: string | null; slug: string; location: string; cover: string | null; blockers: string[] }>;
  upcoming: OwnerStay[]; month_cents: number; coming_cents: number; paid_year_cents: number; data_checks: unknown; to_sign: Array<{ token: string; title: string; listing: string | null; sent_at: string }>; unread: number; payouts_ready: boolean; bank_added: boolean }
export interface OwnerStay { number: string; listing_id: string; listing: string; check_in: string; check_out: string; nights: number; guests: number; guest: string; own: boolean; status: string;
  split: { base_cents: number; fee_pct: number; fee_cents: number; owner_cents: number; damage_cents: number } }

/** The signed-in owner, or null (a guest account, or nobody). */
export const currentOwner = cache(async (): Promise<{ guest: Guest; home: OwnerHome } | null> => {
  const g = await currentGuest();
  if (!g) return null;
  const home = await rpc<OwnerHome>('owner_home', { p_session: g.session }).catch(() => null);
  return home ? { guest: g, home } : null;
});
/** Owner pages: a visitor signs in first; a signed-in guest who is not an owner is told how to become one. */
export async function requireOwner(next = '/owner'): Promise<{ guest: Guest; home: OwnerHome }> {
  await requireGuest(next);
  const o = await currentOwner();
  if (!o) redirect('/owner/not-yet');
  return o;
}
const db: PaymentsDb = { rpc: <T,>(fn: string, args?: Record<string, unknown>) => rpc<T>(fn as DbFn, args ?? {}) };

// ---------------------------------------------------------------- notices: email, app alert, text
interface DueNotice { id: number; push: boolean; code: string; title: string; body: string; url: string | null; data: { facts?: Array<[string, string]>; note?: string | null; reason?: string | null; page?: string | null }; to: string | null; also?: string | null; name: string | null; customer_id: string | null }
const NOTICE_SET = new Set<string>(NOTICE_CODES);
export async function sendNotices(): Promise<{ emailed: number }> {
  const due = await rpc<DueNotice[]>('notices_to_email', { p_limit: 50 });
  let n = 0;
  const again: number[] = [];
  for (const d of due) {
    if (d.to && !d.to.endsWith('@deleted.invalid') && NOTICE_SET.has(d.code)) {
      // a changed sign-in email goes to the address before it too
      for (const to of new Set([d.to, d.also ?? d.to])) await queueMail(to, d.code as Code & 'owner_stay_new', { name: d.name, title: d.title, body: d.body, url: d.url, facts: d.data.facts, note: d.data.note ?? null, reason: d.data.reason ?? null }, `notice:${d.id}`)
        .then(() => { n++; }).catch(() => { again.push(d.id); });
    }
    if (d.customer_id && d.push !== false) await queuePush(d.customer_id, d.title, d.body.slice(0, 160), d.url ?? '/owner', `notice:${d.id}`);
  }
  // one that could not be queued is due again (for a day), and the job says so
  if (again.length) { await rpc('notices_again', { p_ids: again }); throw new Error(`${again.length} notices could not be queued`); }
  return { emailed: n };
}

/** The daily or weekly summary of notices a person chose to get together (after the hour in Settings). */
export async function sendDigests(): Promise<{ sent: number }> {
  const due = await rpc<Array<{ who: string; to: string | null; name: string | null; weekly: boolean; items: Array<[string, string]> }>>('notify_digest_due');
  let n = 0, failed = 0;
  for (const d of due) {
    if (!d.to || d.to.endsWith('@deleted.invalid') || !d.items?.length) continue;
    await queueMail(d.to, 'notice_digest', { name: d.name, weekly: d.weekly, items: d.items.map(([t, u]) => [t, u ? `${origin()}${u}` : ''] as [string, string]) }, `digest:${d.who}:${new Date().toISOString().slice(0, 10)}`)
      .then(() => { n++; }).catch(() => { failed++; });
  }
  if (failed) throw new Error(`${failed} summaries could not be queued`);
  return { sent: n };
}

/** Urgent texts go to the hub's gateway one after another; this site holds no phone key. */
export const fakeTexts = new FakeTextGateway();
export async function sendTexts(): Promise<{ sent: number }> {
  const jobs = await rpc<TextJob[]>('texts_take', { p_limit: 10 });
  let sent = 0;
  const hubSet = !!(env('HUB_INTERNAL_URL') && env('HUB_KEY_ID') && env('HUB_KEY_SECRET'));
  const gateway = hubSet ? hubGateway(hubPost) : isProduction() ? null : fakeTexts;
  for (const j of jobs) {
    const r = gateway ? await gateway.send(j) : { state: 'retry' as const, error: 'hub not configured' };
    await rpc('text_result', { p_id: j.id, p_state: r.state, p_hub_id: r.state === 'sent' ? r.hubId : null, p_error: r.state === 'sent' ? null : r.error });
    if (r.state === 'sent') sent++;
  }
  return { sent };
}

// ---------------------------------------------------------------- statements and payouts (the tick)
export async function ownerMoney(): Promise<Record<string, unknown>> {
  const built = await rpc<{ built: number }>('statements_due');
  const waiting = await rpc<number>('payouts_waiting');
  const weekly = await rpc<number>('owner_weekly');
  const people = await rpc<{ commission_lines: number }>('tick_staff_money');
  await rpc('tick_rewards');
  await rpc('help_stuck_trim');
  return { built: built.built, waiting, weekly, commission_lines: people.commission_lines };
}

/** Personal staff moments (commission approved or paid, a pay statement ready): one email each in BOOOK's theme. */
export async function sendStaffMail(): Promise<{ queued: number }> {
  const due = await rpc<Array<{ id: number; email: string; title: string; line: string; url: string }>>('staff_mail_take', { p_limit: 30 });
  for (const m of due) await staffNote([m], m.title, m.line, m.url, `staffmail:${m.id}`);
  return { queued: due.length };
}
/** Airwallex for payouts, only with its keys (REQ-088); without them payouts stay manual. */
let awxPayouts: AirwallexPayoutsApi | null | undefined;
function payoutsApi(): AirwallexPayoutsApi | null {
  if (awxPayouts === undefined) {
    const clientId = env('AIRWALLEX_CLIENT_ID'), apiKey = env('AIRWALLEX_API_KEY');
    awxPayouts = clientId && apiKey ? airwallexPayoutsApi({ clientId, apiKey, env: env('AIRWALLEX_ENV') === 'demo' ? 'demo' : 'prod' }) : null;
  }
  return awxPayouts;
}
/** Payouts whose hold has passed. An owner with a verified bank account and an Admin approval is paid through Airwallex
 *  (kit sql/airwallex-payout.sql.tmpl); every other payout becomes an Admin To do (send the e-Transfer, mark it done: kit
 *  sql/manual-payout.sql.tmpl). The test provider still pays out by itself. */
export async function sendPayouts(): Promise<{ sent: number; failed: number }> {
  const awx = payoutsApi();
  let trouble: string | null = null;
  // no key: the switch goes off (0073), so approved payouts get their hand To do; an Airwallex error never stops the rest
  if (!awx) await db.rpc('payout_awx_no_key');
  else try { await runAirwallexPayouts(awx, db, { decrypt: (stored) => decryptField(stored, fieldKeysFromEnv(process.env)) }); } catch (e) { trouble = e instanceof Error ? e.message : 'failed'; }
  const pay = payments();
  // the rest is done first, then the job says that Airwallex failed
  const told = (r: { sent: number; failed: number }) => { if (trouble) throw new Error(`Airwallex payouts: ${trouble}`); return r; };
  if (!pay) { await queueManualPayouts(db); return told({ sent: 0, failed: 0 }); }
  const r = await runPayouts(pay.adapter, db, { limit: 20 });
  if (awx) await queueManualPayouts(db);
  return told({ sent: r.sent, failed: r.failed });
}

/** The payout account: made once per person at the payment provider, then a fresh one-use setup link. Outside
 *  production with the stand-in provider the setup completes at once, so the flow can be tried end to end. */
export async function payoutSetupUrl(who: { party_id: string; email: string; account_id: string | null }, back: string): Promise<string> {
  const pay = payments();
  if (!pay) throw new Error('Nothing to set up: our Finance team sends your payouts by Interac e-Transfer to the email on your account.');
  const r = await connectOnboarding(pay.adapter, db, { party: { id: who.party_id, email: who.email, name: who.email }, accountId: who.account_id, country: 'CA', refreshUrl: `${origin()}${back}?setup=again`, returnUrl: `${origin()}${back}?setup=done` });
  if (pay.mode === 'fake') {
    await (pay.adapter as FakePayments).completeOnboarding(r.accountId, { payoutsEnabled: true });
    await connectRefresh(pay.adapter, db, r.accountId, who.party_id);
    return `${back}?setup=done`;
  }
  return r.url;
}
/** The return page: what the provider says now is kept (the return address itself proves nothing). */
export async function payoutRefresh(who: { party_id: string; account_id: string | null }): Promise<void> {
  const pay = payments();
  if (!pay || !who.account_id) return;
  await connectRefresh(pay.adapter, db, who.account_id, who.party_id).catch(() => console.error('payout account could not be read'));
}
