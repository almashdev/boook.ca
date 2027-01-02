import 'server-only';
import { INDEXNOW_ENDPOINT, indexNowBody, indexNowKey } from '@almash/kit/seo';
import type { Job } from '@almash/kit/platform';
import { adminDigest, type DigestLine } from '@almash/kit/email';
import { rpc } from '@/lib/db/repo';
import { origin } from '../env';
import { gscSync } from '@/integrations/search';
import { gatedPages, sitemapPages } from '../public';
import { runDriveImport } from '../drive-import';
import { syncLine } from '../line';
import { releaseDeposits, renewDeposits, standardisePhotos } from '../stay-set';
import { queueMail, sendOutbox } from '../mail';
import { dollars } from '@/lib/money';
import { guestOps, firstCrew, operationsMoments, purgeIds, watchStays } from '../operations';
import { carryMoments, carryRounds } from '../carry';
import { ownerMoney, sendDigests, sendNotices, sendPayouts, sendStaffMail, sendTexts } from '../owners';
import { sendPush } from '../push';
import { runGlance } from '../glance';
import { followLeads } from '../leads';
import { sendCallMails } from '../calls';
import { sendDatesOpen } from '../saved';
import { watchFleet } from '../fleet';
import { claimsDue } from '../claim';
import { chase, interest, invites, purgePhotos, sendCars, syncAjar } from '../supply';
import { sendGreetings } from '../greetings';
import { sendCampaigns } from '../campaigns';
import { sendInvites } from '../invites';
import { signDocs } from '../sign-docs';
import { runNotes } from '../notes';
import { watchCardPage } from '../card-watch';
import { matchEtransfers } from '../etransfers';
import { sweepHolds } from '../deposit-hold';
import { sendMoneyMails } from '../invoices';
import { placeDeposits, retryDrops, sendOpenRefunds, stayMoments, syncFeeds } from '../stays';

/** The books: every new money event posted once; on the 1st, last month's statement for Finance. */
async function postLedger(): Promise<void> {
  const r = await rpc<{ posted: number; failed: number; statement: { month: string; to: string[]; revenue_cents: number; expense_cents: number; net_cents: number; owed_cents: number } | null }>('ledger_sweep', { p_limit: 500 });
  const s = r.statement;
  if (s) for (const to of s.to) await queueMail(to, 'staff_note', { title: `The books for ${s.month}`, line: `Revenue ${dollars(s.revenue_cents, true)}, expenses ${dollars(s.expense_cents, true)}, net ${dollars(s.net_cents, true)}. Owed to owners and partners: ${dollars(s.owed_cents, true)}. Check it, then close the month.`, url: '/staff/accounting?view=pl' }, `ledger:${s.month}`);
}

/** The Admin's daily email (0057, kit sql/admin-email-quiet.sql.tmpl): one per Admin with lines waiting, from 07:00 Toronto. */
async function sendAdminDigests(): Promise<number> {
  const due = await rpc<Array<{ staff_id: string; email: string; name: string; lines: DigestLine[] }>>('admin_digests');
  for (const d of due) {
    const m = adminDigest(d.lines, `${origin()}/admin`);
    await queueMail(d.email, 'admin_digest', { name: d.name, items: m.items, count: d.lines.length, url: '/admin' }, `${d.staff_id}:${Math.max(...m.ids)}`);
    await rpc('admin_digest_done', { p_staff: d.staff_id, p_ids: m.ids });
  }
  return due.length;
}

/** Each person's day by role, once a day from the set hour (0148). The database marks it sent before it is queued, so nobody gets two. */
async function sendStaffDay(): Promise<number> {
  const due = await rpc<Array<{ staff_id: string; email: string; name: string; day: string; parts: Array<{ title: string; url: string; count: number; items: Array<[string, string]> }> }>>('staff_digest_due');
  let failed = 0;
  for (const d of due) await queueMail(d.email, 'staff_daily', { name: d.name, day: d.day, parts: d.parts }, `day:${d.staff_id}:${d.day}`).catch(() => { failed++; });
  if (failed) throw new Error(`${failed} daily summaries could not be queued`);
  return due.length;
}

/** The end of the day and the week, by role (0286). */
async function sendStaffRounds(): Promise<number> {
  const due = await rpc<Array<{ kind: 'evening' | 'weekly'; staff_id: string; email: string; name: string; day: string; parts: Array<{ title: string; url: string; count: number; items: Array<[string, string]> }> }>>('staff_rounds_due');
  let failed = 0;
  for (const d of due) await queueMail(d.email, d.kind === 'evening' ? 'staff_evening' : 'staff_weekly', { name: d.name, day: d.day, parts: d.parts }, `${d.kind}:${d.staff_id}:${d.day}`).catch(() => { failed++; });
  if (failed) throw new Error(`${failed} summaries could not be queued`);
  return due.length;
}

/** A chat nobody answers (0233): a To do, the team told again every hour, and one message to the person who waits. */
async function replyWatch(): Promise<{ todos: number; told: number }> {
  const todos = await rpc<number>('reply_watch');
  const mails = await rpc<Array<{ email: string; name: string | null; body: string; once: string }>>('chat_waits');
  for (const m of mails) await queueMail(m.email, 'chat_reply_visitor', { name: m.name, body: m.body, page: '/' }, m.once);
  return { todos, told: mails.length };
}

// The jobs of the minute tick (POST /api/tick, called every minute by the server's scheduler).
async function indexNow(): Promise<number> {
  if (!origin().startsWith('https://')) return 0;       // a test copy tells nobody
  const due = await rpc<Array<{ id: number; path: string }>>('indexnow_due', { p_limit: 100 });
  if (!due.length) return 0;
  const r = await fetch(INDEXNOW_ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, signal: AbortSignal.timeout(10_000),
    body: JSON.stringify(indexNowBody(origin(), indexNowKey(origin()), [...new Set(due.map((d) => d.path))])) });
  if (!r.ok) throw new Error(`IndexNow answered ${r.status}`);    // busy, down or refused: stays queued for the next tick, and the failed job says so
  await rpc('indexnow_mark', { p: { ids: due.map((d) => d.id), outcome: String(r.status) } });
  return due.length;
}

/** The SEO grid is too large for the IndexNow queue: once a day a window of its core addresses is sent (src/lib/seo-grid). */
async function indexNowGrid(): Promise<void> {
  if (!origin().startsWith('https://')) return;
  const { indexNowWindow } = await import('@/lib/seo-grid/engine');
  const { BOOOK } = await import('@/lib/seo-grid/defs');
  const r = await fetch(INDEXNOW_ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, signal: AbortSignal.timeout(20_000),
    body: JSON.stringify(indexNowBody(origin(), indexNowKey(origin()), indexNowWindow(BOOOK, Math.floor(Date.now() / 86_400_000)))) });
  if (!r.ok) throw new Error(`IndexNow answered ${r.status}`);
}

/** Search Console, once a day (the database holds the gate): the pages inspected are this site's own sitemap paths. */
async function syncSearchConsole(): Promise<void> {
  const fixed = ['/', '/book', '/cars-for-rent', '/owners', '/list-your-property', '/owners/guide', '/partners', '/partners/guide', '/rewards', '/about', '/faq', '/answers', '/guide', '/contact', '/careers', '/terms', '/privacy'];
  await gscSync({ begin: async () => { const [pages, gated] = await Promise.all([sitemapPages().catch(() => []), gatedPages().catch(() => [])]);
      return rpc<{ due: boolean }>('gsc_sync_begin', { p_pages: [...fixed, ...(gated.length ? ['/rentals'] : []), ...pages.map((p) => p.path)].map((path) => ({ path })) }); },
    finish: (p) => rpc('gsc_sync_finish', { p }) });
}

export const JOBS: readonly Job[] = [
  { name: 'alerts', every: 1, run: () => rpc('tick_minutely') },
  { name: 'greetings', every: 1, run: () => sendGreetings() },   // the holiday greeting of the day (0207); before the outbox, so a late one is stopped first
  { name: 'call-mails', every: 1, run: () => sendCallMails() },   // booked calls (0283); before the outbox, so a confirmation goes out in the same minute
  { name: 'campaigns', every: 1, run: () => sendCampaigns() },   // what an Admin approved, and new places once a week (0285)
  { name: 'invites', every: 1, run: () => sendInvites() },   // calendar invites, their changes and cancellations (0286)
  { name: 'outbox', every: 1, run: () => sendOutbox() },
  { name: 'stays', every: 1, run: () => stayMoments() },
  { name: 'dates-open', every: 1, run: () => sendDatesOpen() },
  { name: 'operations', every: 1, run: () => operationsMoments() },
  { name: 'first-crew', every: 1, run: () => firstCrew() },
  { name: 'stay_watch', every: 1, run: () => watchStays() },
  { name: 'id-purge', every: 60, run: () => purgeIds() },
  { name: 'guest-ops', every: 5, run: () => guestOps() },
  { name: 'carry-moments', every: 1, run: () => carryMoments() },   // before the notices, so what it writes goes out in the same minute (0263)
  { name: 'carry-rounds', every: 15, run: () => carryRounds() },
  { name: 'pay-parts', every: 15, run: async () => ({ parts: await rpc<number>('pay_plan_rounds'), invoices: await rpc<number>('invoice_rounds') }) },   // late parts and invoices (0279, 0280): a To do; the reminders only while their settings are on
  { name: 'sign-chase', every: 15, run: () => rpc<number>('sign_rounds') },   // who was asked to sign and did not (0301)
  { name: 'money-mail', every: 1, run: () => sendMoneyMails() },
  { name: 'expense-repeat', every: 60, run: () => rpc('expense_repeat_due') },
  { name: 'notices', every: 1, run: () => sendNotices() },
  { name: 'texts', every: 1, run: () => sendTexts() },
  { name: 'texts-stale', every: 15, run: async () => ({ texts: await rpc<number>('texts_drop_stale'), emails: await rpc<number>('mail_drop_late') }) },
  { name: 'digests', every: 15, run: () => sendDigests() },
  { name: 'birthday-credit', every: 60, run: () => rpc('birthday_credits') },
  { name: 'social-plan', every: 720, run: () => rpc('social_generate', {}) },
  { name: 'staff-mail', every: 1, run: () => sendStaffMail() },
  { name: 'push', every: 1, run: () => sendPush() },
  { name: 'glance', every: 1, run: () => runGlance() },
  { name: 'owner-money', every: 60, run: () => ownerMoney() },
  { name: 'payouts', every: 5, run: () => sendPayouts() },
  { name: 'deposits', every: 5, run: async () => ({ ...(await sweepHolds()), ...(await retryDrops()), ...(await placeDeposits()) }) },
  { name: 'etransfers', every: 5, run: () => matchEtransfers() },   // after the bank emails of /api/webhooks/mail (0262)
  { name: 'refunds', every: 5, run: () => sendOpenRefunds() },
  { name: 'deposit-release', every: 15, run: () => releaseDeposits() },
  { name: 'deposit-renew', every: 60, run: () => renewDeposits() },
  { name: 'photo-standard', every: 1, run: () => standardisePhotos() },
  { name: 'feeds', every: 1, run: () => syncFeeds() },
  { name: 'drive-import', every: 1, run: () => runDriveImport() },
  { name: 'indexnow', every: 5, run: indexNow },
  { name: 'notes', every: 60, run: () => runNotes() },
  { name: 'indexnow-grid', every: 1440, run: indexNowGrid },
  { name: 'gsc', every: 30, run: syncSearchConsole },
  { name: 'sitemap-rows', every: 10, run: () => rpc('sitemap_rows_refresh') },
  { name: 'line', every: 10, run: () => syncLine() },
  { name: 'ledger', every: 1, run: () => postLedger() },
  { name: 'checkins', every: 5, run: () => rpc('checkins_tick') },
  { name: 'owner-stages', every: 15, run: () => rpc('owner_stages_tick') },
  { name: 'housekeeping', every: 15, run: () => rpc('tick_housekeeping') },
  // CarmaCars release 50 port (0057): crash To dos with no report for 24 hours close; the Admins' daily email from 07:00
  { name: 'slow_pages', every: 60, run: () => rpc('slow_pages_tick') },
  { name: 'crash_sweep', every: 60, run: () => rpc('crash_todos_sweep') },
  { name: 'admin_digest', every: 15, run: () => sendAdminDigests() },
  // 0148: the staff day, dates picked with nothing sent (a To do only, never an email), and the nightly look at stay data
  { name: 'staff-day', every: 15, run: () => sendStaffDay() },
  { name: 'staff-rounds', every: 15, run: () => sendStaffRounds() },
  { name: 'abandoned-requests', every: 10, run: () => rpc('abandoned_requests') },
  // 0171: forms typed and not sent, the one email to finish them, claims without contact and reminders
  { name: 'leads', every: 5, run: () => followLeads() },
  { name: 'stay-sweep', every: 30, run: () => rpc('stay_sweep_run') },
  { name: 'reply-watch', every: 1, run: () => replyWatch() },
  { name: 'card-page', every: 1440, run: () => watchCardPage() },
  // Lens (0083): recordings, clicks and frames past the keep days go once an hour
  { name: 'lens', every: 60, run: () => rpc('lens_housekeeping') },
  // the Live map (0125): visits older than 8 days go once a day
  { name: 'visit-purge', every: 1440, run: () => rpc('visit_live_purge') },
  // local businesses (0120): ask the next one when nobody answers, invitations, and Ajar members' listings
  { name: 'supply-chase', every: 5, run: () => chase() },
  { name: 'pick-kinds', every: 60, run: () => rpc('pick_watch') },   // a kind guests can pick has nothing to book: a To do (0258)
  { name: 'supply-interest', every: 30, run: () => interest() },
  { name: 'supply-invites', every: 10, run: () => invites() },
  { name: 'supply-claims', every: 5, run: () => claimsDue() },   // reminders of unfinished claims (0185)
  { name: 'supply-photos', every: 30, run: () => purgePhotos() },
  { name: 'supply-ajar', every: 30, run: () => syncAjar() },
  { name: 'supply-cars', every: 5, run: () => sendCars() },
  // documents to sign (REQ-112): the signed copies and their emails, PDFs of withdrawn ones, and a daily look at the signatures
  { name: 'sign-copies', every: 1, run: () => signDocs.copies() },
  { name: 'sign-files', every: 60, run: () => signDocs.clearFiles() },
  { name: 'sign-check', every: 1440, run: () => signDocs.check() },
  // the CarmaCars cars on this site are the ones in their feed (REQ-121)
  { name: 'fleet-watch', every: 5, run: () => watchFleet() }
];
