import Link from 'next/link';
import type { ReactNode } from 'react';
import { dollars } from '@/lib/money';
import { day as calendarDate } from '@/lib/dates';
import { torontoDay } from '@/lib/toronto-day';
import { SaidOnce } from '@almash/kit/ui/said';

// The owner account's look: the site's sand page, white cards, black buttons and the gold accent (the guest account's
// pattern). A status is always a word.
export const NAV: Array<[string, string]> = [['/owner', 'Overview'], ['/owner/stays', 'Stays'], ['/owner/performance', 'Performance'], ['/owner/statements', 'Statements'], ['/owner/payouts', 'Payouts'], ['/owner/documents', 'Documents'], ['/owner/updates', 'Updates'], ['/owner/profile', 'Profile']];
export function OwnerPage({ title, lead, current, unread = 0, children }: { title: string; lead?: string; current: string; unread?: number; children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-[#F5F3F0] pt-24 pb-16"><div className="container mx-auto px-4 max-w-4xl">
      <nav aria-label="Owner account" className="flex flex-wrap gap-1 mb-6 border-b border-gray-300">
        {NAV.map(([href, label]) => {
          const on = href === '/owner' ? current === '/owner' : current.startsWith(href);
          return <Link key={href} href={href} aria-current={on ? 'page' : undefined} className={`px-3 py-2 text-sm font-medium border-b-2 ${on ? 'border-[#C9A84C] text-[#0A0A0A]' : 'border-transparent text-gray-600 hover:text-[#0A0A0A]'}`}>{label}{href === '/owner/updates' && unread > 0 ? ` (${unread})` : ''}</Link>;
        })}
      </nav>
      <h1 className="text-3xl font-bold text-[#0A0A0A] mb-1">{title}</h1>
      {lead && <p className="text-gray-700 mb-6">{lead}</p>}
      {children}
    </div></div>
  );
}
export function Note({ sp }: { sp: { error?: string; ok?: string } }) {
  if (sp.error) return <p role="alert" className="mb-4 border-l-4 border-red-600 bg-white p-3 text-sm"><strong>Not done.</strong> {sp.error}</p>;
  if (sp.ok) return <SaidOnce text="Saved." params={['ok']} />;
  return null;
}
export const Box = ({ title, children, id }: { title?: string; children: ReactNode; id?: string }) => (
  <section id={id} className="scroll-mt-24 bg-white border border-gray-200 p-5 mb-4">{title && <h2 className="text-lg font-bold text-[#0A0A0A] mb-3">{title}</h2>}{children}</section>
);
export const money = (c: number) => (c < 0 ? `-${dollars(-c, true)}` : dollars(c, true));
// a calendar date as it is; a moment as its Toronto day
export const day = (iso: string | null | undefined): string => (iso && iso.length > 10 ? torontoDay(iso) : calendarDate(iso));
export { monthName as month } from '@/lib/clock';
export const btn = 'btn btn--primary rounded-none! min-h-11 px-4 py-2 bg-[#0A0A0A] text-white text-sm font-medium';
export const btnGold = 'btn btn--primary rounded-none! min-h-11 px-4 py-2 bg-[#C9A84C] text-[#0A0A0A] text-sm font-bold';
export const btnLine = 'inline-flex items-center justify-center min-h-11 px-4 py-2 border border-[#0A0A0A] bg-white text-sm font-medium';
export const field = 'block w-full border border-gray-300 p-2 mt-1 bg-white text-base min-h-11 disabled:bg-gray-100 disabled:text-gray-600';
export const STATUS: Record<string, string> = { draft: 'Draft', live: 'Live on BOOOK', hidden: 'Offline', submitted: 'With our team for review', changes: 'Changes asked', approved: 'Approved',
  confirmed: 'Confirmed', checked_in: 'Guests in', checked_out: 'Ended', completed: 'Ended', cancelled: 'Cancelled', pending: 'Waiting', held: 'On hold', sending: 'Sending', sent: 'Sent', failed: 'Failed',
  canceled: 'Cancelled', reversed: 'Returned', signed: 'Signed', superseded: 'Replaced', void: 'Withdrawn', asked: 'Asked', declined: 'Declined', earned: 'Earned, being checked' };
