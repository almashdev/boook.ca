import { notFound } from 'next/navigation';
import { BarKey, Bars } from '@/features/owner/Bars';
import { Box, btnLine, day, field, money, month, OwnerPage } from '@/features/owner/ui';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { change, lastTwelve, monthAdd, rates, type PerfMonth } from '@/lib/performance';
import { requireOwner } from '@/server/owners';

type Perf = { today: string; since: string | null; months: PerfMonth[]; next90: { available: number; booked: number; revenue_cents: number }; listing_id: string | null; properties: Array<{ id: string; title: string }> };
const pct = (v: number | null) => (v === null ? 'None yet' : `${Math.round(v * 100)}%`), cash = (v: number | null) => (v === null ? 'None yet' : money(v));
const Tile = ({ label, value, note }: { label: string; value: string; note?: string | null }) => <div className="bg-white border border-gray-200 p-4"><p className="text-sm text-gray-600">{label}</p><p className="text-2xl font-bold break-words">{value}</p>{note && <p className="text-xs text-gray-600 mt-1">{note}</p>}</div>;

// How the owner's properties do: every number counted from real nights and stays (app.owner_performance).
export default async function Performance({ searchParams }: { searchParams: Promise<{ property?: string }> }) {
  const { guest, home } = await requireOwner('/owner/performance');
  const { property } = await searchParams, id = /^[0-9a-f-]{36}$/.test(property ?? '') ? property! : null;
  const p = await rpc<Perf>('owner_performance', { p_session: guest.session, p: id ? { listing_id: id } : {} }).catch((e) => { if (e instanceof DbRefusal) notFound(); throw e; });
  const rows = lastTwelve(p.months, p.today), now = rows[11]!, prev = rows[10]!.now, r = rates(rows.flatMap((x) => (x.now ? [x.now] : []))), n90 = rates([p.next90]);
  const short = (m: string) => month(m).slice(0, 3), against = (was: number | undefined, words: string) => { const c = change(now.now?.revenue_cents ?? 0, was); return c ? `${c} than ${words}`.replace('the same than', 'the same as') : null; };
  return (
    <OwnerPage title="Performance" lead="Counted from your real stays. Revenue is the nightly revenue before our fee, spread over the nights of each stay. Your own nights and blocked nights are left out." current="/owner/performance" unread={home.unread}>
      {p.properties.length > 1 && <form method="get" className="flex flex-wrap gap-2 items-end mb-4"><label className="text-sm font-medium">Property<select name="property" defaultValue={p.listing_id ?? ''} className={field}><option value="">All properties</option>{p.properties.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</select></label><button className={`${btnLine} min-h-11`}>Show</button></form>}
      {p.months.length === 0 ? <Box><p className="text-gray-700">Your numbers start on the day your first property goes live.</p></Box> : <>
        <h2 className="font-bold text-lg mb-2">The last 12 months{p.since && p.since > `${rows[0]!.month}-01` ? `, from ${day(p.since)}` : ''}</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
          <Tile label="Occupancy" value={pct(r.occupancy)} note={`${r.booked} of ${r.available} open nights`} /><Tile label="Average nightly rate" value={cash(r.nightly_cents)} note="Revenue for each booked night" />
          <Tile label="Revenue per open night" value={cash(r.per_available_cents)} note="Revenue for each night that could be booked" /><Tile label="Revenue" value={money(r.revenue_cents)} /></div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
          <Tile label={`${month(now.month)}, booked so far`} value={money(now.now?.revenue_cents ?? 0)} note={[against(prev?.revenue_cents, month(monthAdd(now.month, -1))), against(now.before?.revenue_cents, month(monthAdd(now.month, -12)))].filter(Boolean).join('; ') || 'Nothing earlier to compare with yet'} />
          <Tile label="Next 90 days" value={n90.occupancy === null ? 'No open nights' : `${pct(n90.occupancy)} booked`} note={`${n90.booked} of ${n90.available} open nights, ${money(n90.revenue_cents)} of revenue`} /></div>
        {rows.some((x) => (x.now?.revenue_cents ?? 0) > 0 || (x.now?.booked ?? 0) > 0 || (x.before?.revenue_cents ?? 0) > 0) ? <>
        <Box title="Revenue by month"><BarKey now="The month" before={rows.some((x) => x.before) ? 'The same month a year before' : undefined} />
          <div dir="rtl" className="overflow-x-auto"><div dir="ltr"><Bars title={`Revenue by month, ${month(rows[0]!.month)} to ${month(now.month)}. The numbers are in the table below.`} fmt={(v) => `$${Math.round(v / 100).toLocaleString('en-CA')}`}
            bars={rows.map((x) => ({ key: x.month, label: short(x.month), value: x.now?.revenue_cents ?? null, before: x.before?.revenue_cents, say: `${month(x.month)}: ${x.now ? money(x.now.revenue_cents) : 'not live yet'}${x.before ? `. A year before: ${money(x.before.revenue_cents)}` : ''}` }))} /></div></div></Box>
        <Box title="Occupancy by month"><div dir="rtl" className="overflow-x-auto"><div dir="ltr"><Bars title="Occupancy by month. The numbers are in the table below." top={1} fmt={(v) => `${Math.round(v * 100)}%`}
          bars={rows.map((x) => { const o = x.now ? rates([x.now]) : null; return { key: x.month, label: short(x.month), value: o?.occupancy ?? null, say: `${month(x.month)}: ${o ? `${pct(o.occupancy)}, ${o.booked} of ${o.available} nights` : 'not live yet'}` }; })} /></div></div></Box></>
          : <Box title="Revenue by month"><p className="text-gray-700">The charts start with your first booked stay.</p></Box>}
        <Box title="The numbers"><div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left border-b border-gray-300">{['Month', 'Revenue', 'A year before', 'Nights booked', 'Occupancy', 'Nightly rate', 'Per open night'].map((h) => <th key={h} scope="col" className="p-2 align-bottom">{h}</th>)}</tr></thead>
          <tbody>{[...rows].reverse().map((x) => { const o = x.now ? rates([x.now]) : null; return <tr key={x.month} className="border-b border-gray-100 [&>td]:p-2 [&>td]:whitespace-nowrap tabular-nums"><th scope="row" className="p-2 text-left font-medium whitespace-nowrap">{month(x.month)}</th>
            {o ? <><td>{money(o.revenue_cents)}</td><td>{x.before ? money(x.before.revenue_cents) : ''}</td><td>{o.booked} of {o.available}</td><td>{pct(o.occupancy)}</td><td>{o.booked ? money(o.nightly_cents!) : ''}</td><td>{o.available ? money(o.per_available_cents!) : ''}</td></> : <td colSpan={6} className="text-gray-600">Not live yet</td>}</tr>; })}</tbody></table></div></Box>
      </>}
    </OwnerPage>
  );
}
