import Link from 'next/link';
import { rpc } from '@/lib/db/repo';
import { Box, btnLine, day, money, month, OwnerPage, STATUS } from '@/features/owner/ui';
import { requireOwner } from '@/server/owners';

type Row = { id: string; period: string; net_cents: number; stays: number; sent_at: string; payout: string | null };
export default async function OwnerStatements() {
  const { guest, home } = await requireOwner('/owner/statements');
  const rows = await rpc<Row[]>('owner_statements', { p_session: guest.session });
  const now = new Date().getFullYear(), years = [...new Set([...rows.map((r) => Number(r.period.slice(0, 4)))])].filter((y) => y <= now).sort((a, b) => b - a);
  return (
    <OwnerPage title="Statements" lead="One statement a month, checked by our Finance team before it is sent: the stays that ended, the management fee, any expenses and the amount for you." current="/owner/statements" unread={home.unread}>
      <Box>
        {rows.length === 0 ? <p className="text-gray-600">Your first statement arrives early in the month after your first stay ends.</p> : (
          <ul className="grid gap-2">{rows.map((r) => <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-2">
            <span><Link className="underline font-medium" href={`/owner/statements/${r.id}`}>{month(r.period)}</Link>: {r.stays} stay{r.stays === 1 ? '' : 's'}, sent {day(r.sent_at)}</span>
            <span className="font-semibold">{money(r.net_cents)}{r.payout ? `, payout ${(STATUS[r.payout] ?? r.payout).toLowerCase()}` : ''}</span></li>)}</ul>)}
      </Box>
      {years.length > 0 && <Box title="Year summary for your taxes"><p className="text-sm text-gray-700 mb-3">Revenue, our fee, expenses and payouts for each year, by month and by property.</p>
        <ul className="grid gap-2">{years.map((y) => <li key={y} className="flex flex-wrap items-center justify-between gap-3"><strong>{y}</strong><span className="flex gap-2"><a className={btnLine} href={`/owner/year/${y}`}>PDF</a><a className={btnLine} href={`/owner/year/${y}?as=csv`}>Spreadsheet (CSV)</a></span></li>)}</ul></Box>}
    </OwnerPage>
  );
}
