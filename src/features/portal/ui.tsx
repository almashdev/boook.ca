import Link from 'next/link';
import type { ReactNode } from 'react';
import { CREW_PAGES, ROLE_LABEL, type Role } from '@/server/session';
import { StaffGuide } from '@/features/guide-me/Help';
import { WhatsNew } from '@/features/whats-new/WhatsNew';
import { LiveRefresh } from './LiveRefresh';
import { StuckHelp } from '@/features/help/StuckHelp';
import { Assistant } from '@/features/assistant/Assistant';
import { dayClock } from '@/lib/clock';
import { VoiceEnhancer } from '@almash/kit/dictation/enhancer';
import { BugReport } from './BugReport';
import { MuteButton } from '@almash/kit/fx';
import { SaidOnce } from '@almash/kit/ui/said';

// The one portal shell for every staff role and for Admin, built on the kit's tokens (@almash/kit/ui/tokens.css) with
// BOOOK's brand values set in globals.css: black, gold and sand, square corners. No colour is typed here: every part
// reads a token, so the site and the portal change together. A status is always a word, never colour alone.
const NAV: Array<{ href: string; label: string; roles?: Role[] }> = [
  { href: '/staff', label: 'Today' }, { href: '/staff/now', label: 'Now' }, { href: '/staff/requests', label: 'Requests' }, { href: '/staff/calendar', label: 'Calendar' },
  { href: '/staff/turnovers', label: 'Turnovers', roles: ['admin', 'operations', 'guest_support', 'crew'] }, { href: '/staff/checkins', label: 'Check-ins', roles: ['admin', 'operations', 'guest_support', 'crew'] }, { href: '/staff/verify', label: 'Guest ID', roles: ['admin', 'guest_support', 'operations'] },
  { href: '/staff/inbox', label: 'Inbox', roles: ['admin', 'guest_support', 'sales', 'operations'] }, { href: '/staff/issues', label: 'Problems', roles: ['admin', 'guest_support', 'operations'] },
  { href: '/staff/maintenance', label: 'Maintenance', roles: ['admin', 'operations', 'guest_support'] }, { href: '/staff/reviews', label: 'Reviews', roles: ['admin', 'guest_support', 'operations', 'sales'] },
  { href: '/staff/unanswered', label: 'Unanswered' }, { href: '/staff/tasks', label: 'Tasks' }, { href: '/staff/leads', label: 'Leads' }, { href: '/staff/phone', label: 'Phone' }, { href: '/staff/visitors', label: 'Visitors' },
  { href: '/staff/money', label: 'Money', roles: ['admin', 'finance'] }, { href: '/staff/deposits', label: 'Deposits', roles: ['admin', 'finance', 'operations', 'guest_support'] }, { href: '/staff/owners', label: 'Owners', roles: ['admin', 'sales', 'operations', 'finance', 'guest_support'] }, { href: '/staff/data-checks', label: 'Data checks', roles: ['admin', 'sales', 'operations', 'finance', 'guest_support'] },
  { href: '/staff/statements', label: 'Statements', roles: ['admin', 'finance'] }, { href: '/staff/payouts', label: 'Payouts', roles: ['admin', 'finance'] }, { href: '/staff/expenses', label: 'Expenses', roles: ['admin', 'finance', 'operations'] },
  { href: '/staff/partners', label: 'Partners', roles: ['admin', 'sales', 'finance'] }, { href: '/staff/referrals', label: 'QR referrals', roles: ['admin', 'sales', 'operations'] }, { href: '/staff/approvals', label: 'Approvals', roles: ['admin'] }, { href: '/staff/alerts', label: 'Alerts' }, { href: '/staff/activity', label: 'Activity' },
  { href: '/staff/commissions', label: 'Commissions', roles: ['admin', 'finance'] }, { href: '/staff/payroll', label: 'Payroll', roles: ['admin', 'finance'] }, { href: '/staff/company', label: 'Company statement', roles: ['admin', 'finance'] },
  { href: '/staff/pay', label: 'My pay' }, { href: '/staff/bug-reports', label: 'Bug reports' }, { href: '/staff/guide', label: 'Guide' }, { href: '/staff/academy', label: 'Academy' }, { href: '/admin/kpis', label: 'Team KPIs', roles: ['admin'] }, { href: '/admin/rewards', label: 'Rewards', roles: ['admin'] },
  { href: '/admin/listings', label: 'Listings', roles: ['admin'] }, { href: '/admin/taxes', label: 'Taxes', roles: ['admin'] }, { href: '/admin/payouts', label: 'Payouts', roles: ['admin'] }, { href: '/admin/seo', label: 'SEO', roles: ['admin'] },
  { href: '/admin/email', label: 'Email log', roles: ['admin'] }, { href: '/admin/settings', label: 'Settings', roles: ['admin'] }, { href: '/admin/staff', label: 'Staff', roles: ['admin'] }, { href: '/admin/health', label: 'Site health', roles: ['admin'] }, { href: '/admin/self-healing', label: 'Self-healing', roles: ['admin'] }, { href: '/admin/lens', label: 'Lens', roles: ['admin'] }, { href: '/admin/reply-channels', label: 'Reply channels', roles: ['admin'] }, { href: '/admin/logs', label: 'Logs', roles: ['admin'] },
  { href: '/staff/daily', label: 'My day' }, { href: '/staff/crew-plan', label: 'Crew plan', roles: ['admin', 'operations', 'guest_support', 'crew'] }, { href: '/staff/supplies', label: 'Supplies', roles: ['admin', 'operations', 'guest_support', 'crew'] }, { href: '/staff/pricing', label: 'Pricing' }, { href: '/staff/records', label: 'Search and files' },
  { href: '/admin/academy', label: 'Academy setup', roles: ['admin'] }, { href: '/admin/terms', label: 'Terms updates', roles: ['admin'] }, { href: '/staff/social', label: 'Social plan', roles: ['admin', 'sales'] }, { href: '/staff/tips', label: 'Tips', roles: ['admin', 'finance'] }, { href: '/staff/accounting', label: 'Accounting', roles: ['admin', 'finance'] }, { href: '/admin/deck', label: 'Investor deck', roles: ['admin'] }, { href: '/admin/investors', label: 'Investors', roles: ['admin'] }
];
export function Shell({ role, current, children }: { role: Role; current: string; children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-[var(--surface)] text-[var(--text)]">
      <header className="bg-[var(--black)] text-[var(--white)]">
        <div className="mx-auto max-w-7xl px-4 py-3 flex items-center justify-between gap-4">
          <Link href={role === 'crew' ? '/staff/turnovers' : '/staff'} className="font-bold tracking-[0.3em]">BOO<span className="text-[var(--accent)]">O</span>K <span className="font-normal tracking-normal text-white/60 text-sm">{ROLE_LABEL[role]}</span></Link>
          <span className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2"><MuteButton /><WhatsNew /><BugReport /><StaffGuide role={role} /><form action="/sso/logout" method="post"><button className="text-sm text-white/80 underline">Sign out</button></form></span>
        </div>
        <nav aria-label="Portal" className="portal-nav mx-auto max-w-7xl px-4 flex flex-wrap gap-1">
          {NAV.filter((n) => (role === 'crew' ? CREW_PAGES.includes(n.href) : !n.roles || n.roles.includes(role))).map((n) => {
            const on = n.href === '/staff' ? current === '/staff' : current.startsWith(n.href);
            return <Link key={n.href} href={n.href} aria-current={on ? 'page' : undefined} className={`px-3 py-2.5 text-sm font-medium text-center whitespace-normal sm:whitespace-nowrap border-b-2 ${on ? 'border-[var(--accent)] text-white' : 'border-transparent text-white/60 hover:text-white'}`}>{n.label}</Link>;
          })}
        </nav>
      </header>
      <main className="portal-main mx-auto max-w-7xl px-4 py-6">{children}</main>
      <VoiceEnhancer buttonClass="min-h-9 rounded border border-[var(--border)] px-3 text-sm font-semibold" />
      <LiveRefresh />
      <StuckHelp role={role} />
      {role !== 'crew' && <Assistant route={current} />}
    </div>
  );
}
/** (owner: "you can fit more than 2 buttons side by side on the top dash") a phone shows three Today tiles a row. */
export const TILE_GRID = 'grid grid-cols-3 gap-2 sm:grid-cols-2 sm:gap-3 md:grid-cols-5';
export function Head({ title, lead, children }: { title: string; lead?: string; children?: ReactNode }) {
  return (<div className="flex flex-wrap items-end justify-between gap-3 mb-5"><div><h1 className="text-2xl md:text-3xl font-bold">{title}</h1>{lead && <p className="text-sm text-[var(--text-2)] mt-1">{lead}</p>}</div><div className="flex flex-wrap gap-2">{children}</div></div>);
}
export function Flash({ sp }: { sp: { error?: string; ok?: string } }) {
  if (sp.error) return <p role="alert" className="mb-4 border-l-4 border-[var(--destructive)] bg-[var(--bg)] p-3 text-sm"><strong>Not done.</strong> {sp.error}</p>;
  if (sp.ok) return <SaidOnce text="Saved." params={['ok']} />;
  return null;
}
export const Card = ({ title, children, warn }: { title?: string; children: ReactNode; warn?: boolean }) => (
  <section className={`bg-[var(--bg)] border ${warn ? 'border-[var(--destructive)] border-l-4' : 'border-[var(--line)]'} p-4 mb-4`}>{title && <h2 className="font-bold text-lg mb-3">{title}</h2>}{children}</section>
);
export const Badge = ({ children, tone = 'plain' }: { children: ReactNode; tone?: 'plain' | 'gold' | 'dark' | 'warn' }) => (
  <span className={`inline-block px-2 py-0.5 text-xs font-semibold ${tone === 'gold' ? 'bg-[var(--accent)] text-[var(--black)]' : tone === 'dark' ? 'bg-[var(--black)] text-[var(--white)]' : tone === 'warn' ? 'bg-[var(--destructive)] text-[var(--white)]' : 'bg-[var(--grey-100)] text-[var(--grey-800)]'}`}>{children}</span>
);
export const statusTone = (s: string): 'plain' | 'gold' | 'dark' | 'warn' => (s === 'requested' || s === 'new' ? 'gold' : s === 'confirmed' || s === 'won' || s === 'checked_in' ? 'dark' : s === 'offered' || s === 'accepted' ? 'gold' : s === 'needs_info' ? 'warn' : 'plain');
export const words = (s: string | null | undefined) => (s ?? '').replace(/_/g, ' ');
export const Empty = ({ children }: { children: ReactNode }) => <p className="border border-dashed border-[var(--grey-300)] bg-[var(--bg)] p-6 text-center text-[var(--text-2)]">{children}</p>;
// the same words on the server and in the browser (the reference platform's Release 46)
export const when = (iso: string | null | undefined) => (iso ? dayClock(iso) : '');
export const btn = 'btn btn--primary rounded-none! px-4 py-2 bg-[var(--black)] text-[var(--white)] text-sm font-medium';
export const btn2 = 'btn btn--ghost rounded-none! px-4 py-2 border border-[var(--black)] text-sm font-medium bg-[var(--bg)]';
export const input = 'border border-[var(--grey-300)] p-2 text-sm bg-[var(--bg)] w-full';
export function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (<div className="overflow-x-auto bg-[var(--bg)] border border-[var(--line)]"><table className="w-full text-sm"><thead><tr className="text-left border-b border-[var(--line)] bg-[var(--grey-50)]">{head.map((h) => <th key={h} scope="col" className="p-3 font-semibold whitespace-nowrap">{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div>);
}
