import Link from 'next/link';
import { rpc } from '@/lib/db/repo';
import { Box, day, money, month, OwnerPage, STATUS } from '@/features/owner/ui';
import { requireOwner } from '@/server/owners';

type Row = { id: string; period: string; net_cents: number; stays: number; sent_at: string; payout: string | null };
export default async function OwnerStatements() {
  const { guest, home } = await requireOwner('/owner/statements');
  const rows = await rpc<Row[]>('owner_statements', { p_session: guest.session });
  return (
    <OwnerPage title="Statements" lead="One statement a month, checked by our Finance team before it is sent: the stays that ended, the management fee, any expenses and the amount for you." current="/owner/statements" unread={home.unread}>
      <Box>
        {rows.length === 0 ? <p className="text-gray-600">Your first statement arrives early in the month after your first stay ends.</p> : (
          <ul className="grid gap-2">{rows.map((r) => <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-2">
            <span><Link className="underline font-medium" href={`/owner/statements/${r.id}`}>{month(r.period)}</Link>: {r.stays} stay{r.stays === 1 ? '' : 's'}, sent {day(r.sent_at)}</span>
            <span className="font-semibold">{money(r.net_cents)}{r.payout ? `, payout ${(STATUS[r.payout] ?? r.payout).toLowerCase()}` : ''}</span></li>)}</ul>)}
      </Box>
    </OwnerPage>
  );
}
