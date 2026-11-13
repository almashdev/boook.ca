import Link from 'next/link';
import { btn, btn2, Card, Empty, Flash, Head, input, words } from '@/features/portal/ui';
import { blockAdd, blockRemove } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';

type Cal = { from: string; to: string; listings: Array<{ id: string; title: string; blocks: Array<{ id: string; from: string; to: string; reason: string }>; stays: Array<{ id: string; number: string; status: string; from: string; to: string; clash: boolean }> }> };
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (s: string, n: number) => iso(new Date(Date.parse(`${s}T00:00:00Z`) + n * 86_400_000));

// The stay calendar: one row per place, one cell per night. A stay holds [check-in, check-out): the check-out day is
// free. Blocks and stays that share a night are marked "clash" in words as well as colour.
export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ from?: string; listing?: string; error?: string; ok?: string }> }) {
  const sp = await searchParams;
  const staff = await requireStaff('/staff/calendar');
  const from = /^\d{4}-\d{2}-\d{2}$/.test(sp.from ?? '') ? sp.from! : iso(new Date());
  const to = addDays(from, 42);
  const listing = /^[0-9a-f-]{36}$/.test(sp.listing ?? '') ? sp.listing! : null;
  const cal = await door<Cal>(staff, 'staff_read', 'calendar', { from, to, ...(listing ? { listing } : {}) });
  const days = Array.from({ length: 42 }, (_, i) => addDays(from, i));
  const back = `/staff/calendar?from=${from}${listing ? `&listing=${listing}` : ''}`;
  return (<>
    <Head title="Calendar" lead={`${from} to ${to}. Gold: open request. Black: confirmed stay. Grey: block. Red outline: clash.`}>
      <Link href={`/staff/calendar?from=${addDays(from, -28)}${listing ? `&listing=${listing}` : ''}`} className={btn2}>Earlier</Link>
      <Link href={`/staff/calendar?from=${addDays(from, 28)}${listing ? `&listing=${listing}` : ''}`} className={btn2}>Later</Link>
      {listing && <Link href={`/staff/calendar?from=${from}`} className={btn2}>All places</Link>}
    </Head>
    <Flash sp={sp} />
    {cal.listings.length === 0 ? <Empty>The calendar shows real listings. Add the first one in Admin, Listings.</Empty> : cal.listings.map((l) => (
      <Card key={l.id} title={l.title}>
        <div className="overflow-x-auto"><div className="grid gap-px min-w-[840px]" style={{ gridTemplateColumns: 'repeat(42, minmax(0, 1fr))' }} role="img" aria-label={`Nights for ${l.title}: ${l.stays.length} stays, ${l.blocks.length} blocks`}>
          {days.map((d) => {
            const stay = l.stays.find((s) => s.from <= d && d < s.to), block = l.blocks.find((b) => b.from <= d && d < b.to);
            const clash = (stay && block) || stay?.clash || l.stays.filter((s) => s.from <= d && d < s.to).length > 1;
            return <div key={d} title={`${d}${stay ? `: ${stay.number} ${words(stay.status)}` : ''}${block ? `: ${block.reason}` : ''}`}
              className={`h-9 text-[10px] flex items-end justify-center pb-0.5 ${stay ? (stay.status === 'confirmed' ? 'bg-[#0A0A0A] text-white' : 'bg-[#C9A84C] text-[#0A0A0A]') : block ? 'bg-gray-400 text-white' : 'bg-gray-100 text-gray-500'} ${clash ? 'outline outline-2 -outline-offset-2 outline-red-600' : ''}`}>{d.slice(8)}</div>;
          })}
        </div></div>
        <ul className="text-sm mt-3 space-y-1">
          {l.stays.map((s) => <li key={s.id}><Link href={`/staff/requests/${s.id}`} className="underline font-medium">{s.number}</Link> {words(s.status)}, {s.from} to {s.to}{s.clash ? <strong className="text-red-700"> (clash)</strong> : ''}</li>)}
          {l.blocks.map((b) => <li key={b.id} className="flex flex-wrap items-center gap-2">Block: {b.reason}, {b.from} to {b.to}
            <form action={blockRemove}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="back" value={back} /><button className="underline text-sm">Remove block</button></form></li>)}
        </ul>
        <form action={blockAdd} className="mt-3 flex flex-wrap items-end gap-2">
          <input type="hidden" name="listing_id" value={l.id} /><input type="hidden" name="back" value={back} />
          <label className="text-xs">First night<input type="date" name="from" required className={input} /></label>
          <label className="text-xs">Free again on<input type="date" name="to" required className={input} /></label>
          <label className="text-xs">Reason<input name="reason" maxLength={200} placeholder="Owner stay, deep clean, held for a guest" className={input} /></label>
          <button className={btn}>Block nights</button>
        </form>
      </Card>))}
  </>);
}
