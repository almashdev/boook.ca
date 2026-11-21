import Link from 'next/link';
import { Box, btnGold, btnLine, day, money, Note, OwnerPage, STATUS } from '@/features/owner/ui';
import { signOut } from '@/server/actions/guest';
import { requireOwner } from '@/server/owners';

// The owner's home: what needs them now (sign, finish a property, set up payouts), their properties, the stays ahead.
export default async function OwnerHome({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { home: h } = await requireOwner('/owner');
  const sp = await searchParams;
  return (
    <OwnerPage title={`Hello${h.name ? `, ${h.name.split(' ')[0]}` : ''}`} lead={`Signed in as ${h.email}. Your management fee is ${h.fee_pct}% of nightly revenue.`} current="/owner" unread={h.unread}>
      <Note sp={sp} />
      {(h.to_sign.length > 0 || !h.payouts_ready || h.properties.length === 0) && (
        <Box title="To do">
          <ul className="grid gap-3">
            {h.to_sign.map((a) => <li key={a.token} className="flex flex-wrap items-center justify-between gap-2"><span>Sign the {a.title.toLowerCase()}{a.listing ? ` for ${a.listing}` : ''}</span><Link className={btnGold} href={`/owner/agreements/${a.token}`}>Read and sign</Link></li>)}
            {h.properties.length === 0 && <li className="flex flex-wrap items-center justify-between gap-2"><span>Add your first property. Start with its address.</span><Link className={btnGold} href="/owner/properties/new">Add a property</Link></li>}
            {!h.payouts_ready && <li className="flex flex-wrap items-center justify-between gap-2"><span>Set up your payout account so statements are paid to you.</span><Link className={btnLine} href="/owner/payouts">Set up payouts</Link></li>}
          </ul>
        </Box>)}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
        <div className="bg-white border border-gray-200 p-4"><p className="text-sm text-gray-600">Earned this month so far</p><p className="text-2xl font-bold">{money(h.month_cents)}</p></div>
        <div className="bg-white border border-gray-200 p-4"><p className="text-sm text-gray-600">Stays ahead</p><p className="text-2xl font-bold">{h.upcoming.length}</p></div>
      </div>
      <Box title="Your properties">
        {h.properties.length === 0 ? <p className="text-gray-600">No properties yet.</p> : (
          <ul className="grid gap-3">{h.properties.map((p) => (
            <li key={p.id} className="border border-gray-200 p-3 flex flex-wrap items-center justify-between gap-3">
              <div><p className="font-semibold"><Link href={`/owner/properties/${p.id}`} className="underline">{p.title}</Link></p>
                <p className="text-sm text-gray-600">{p.location}. {STATUS[p.status === 'live' ? 'live' : p.review] ?? p.review}</p>
                {p.status !== 'live' && p.blockers.length > 0 && <p className="text-sm text-gray-700 mt-1">Before it can go live: {p.blockers.join('; ')}.</p>}</div>
              <Link href={`/owner/properties/${p.id}`} className={btnLine}>Open</Link>
            </li>))}</ul>)}
        <p className="mt-4"><Link href="/owner/properties/new" className={btnLine}>Add a property</Link></p>
      </Box>
      <Box title="Stays ahead">
        {h.upcoming.length === 0 ? <p className="text-gray-600">No stays booked yet. We tell you by email the moment one is.</p> : (
          <ul className="grid gap-2">{h.upcoming.map((s) => <li key={s.number} className="flex flex-wrap justify-between gap-2 border-b border-gray-100 pb-2"><span>{s.listing}: {day(s.check_in)} to {day(s.check_out)}, {s.guests} guest{s.guests === 1 ? '' : 's'}{s.own ? ' (your own stay)' : ''}</span>
            <span className="font-medium">{s.own ? '$0' : `Your share ${money(s.split.owner_cents)}`}</span></li>)}</ul>)}
      </Box>
      <form action={signOut}><button className={btnLine}>Sign out</button></form>
    </OwnerPage>
  );
}
