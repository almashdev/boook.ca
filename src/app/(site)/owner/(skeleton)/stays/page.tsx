import { dayRange } from '@/lib/dates';
import { rpc } from '@/lib/db/repo';
import { Box, money, OwnerPage, STATUS } from '@/features/owner/ui';
import { requireOwner, type OwnerStay } from '@/server/owners';

// Every stay at the owner's properties: dates, nights, guests and the owner's share. Never the guest's contact, the
// taxes, the cleaning fee or what the guest paid in total (owner fee privacy).
export default async function OwnerStays() {
  const { guest, home } = await requireOwner('/owner/stays');
  const stays = await rpc<OwnerStay[]>('owner_stays', { p_session: guest.session });
  return (
    <OwnerPage title="Stays" lead="Every stay at your properties in the last year and ahead. Your share is the nightly revenue after discounts, less the management fee." current="/owner/stays" unread={home.unread}>
      <Box>
        {stays.length === 0 ? <p className="text-gray-600">No stays yet.</p> : (
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left border-b border-gray-200">{['Stay', 'Place', 'Dates', 'Nights', 'Guests', 'Status', 'Stay revenue', 'Fee', 'Your share'].map((h) => <th key={h} scope="col" className="p-2 whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody>{stays.map((s) => (
              <tr key={s.number} data-row={s.number} className="border-b border-gray-100"><td className="p-2 whitespace-nowrap">{s.number}</td><td className="p-2">{s.listing}</td><td className="p-2 whitespace-nowrap">{dayRange(s.check_in, s.check_out)}</td>
                <td className="p-2">{s.nights}</td><td className="p-2">{s.own ? 'Your own stay' : `${s.guests}, ${s.guest}`}</td><td className="p-2">{STATUS[s.status] ?? s.status}</td>
                <td className="p-2">{money(s.split.base_cents)}</td><td className="p-2">{s.split.fee_cents ? `-${money(s.split.fee_cents)}` : money(0)}</td><td className="p-2 font-semibold">{money(s.split.owner_cents)}</td></tr>))}</tbody></table></div>)}
        <p className="text-sm text-gray-600 mt-3">A cancelled stay counts only what the guest paid and did not get back. Damage a guest paid for is added on your statement.</p>
      </Box>
    </OwnerPage>
  );
}
