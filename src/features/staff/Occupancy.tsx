import Link from 'next/link';
import { day } from '@/lib/dates';

type Stay = { id: string; number: string; check_out: string; place: string; guest: string | null };
export type Tonight = { day: string; arrivals: Stay[]; departures: Stay[]; in_house: Stay[]; free: Array<{ id: string; place: string }>; places: number };
/** Today at a glance above the calendar (app.s_occupancy): who arrives and leaves, who is in, and what is available tonight. */
export function Occupancy({ o }: { o: Tonight }) {
  const box = (title: string, count: string, rows: Array<{ id: string; href: string; name: string; more?: string }>, none: string) => (
    <details className="bg-[var(--bg)] border border-[var(--line)] group">
      <summary className="p-3 cursor-pointer list-none [&::-webkit-details-marker]:hidden"><span className="block text-2xl font-bold tabular-nums">{count}</span><span className="text-sm text-[var(--text-2)] underline decoration-dotted underline-offset-4">{title}</span></summary>
      {rows.length === 0 ? <p className="px-3 pb-3 text-sm">{none}</p> : <ul className="px-3 pb-2 text-sm divide-y divide-[var(--line)]">{rows.map((r) => <li key={r.id}><Link href={r.href} className="block py-2.5"><span className="underline font-medium">{r.name}</span>{r.more && <span className="block text-[var(--text-2)]">{r.more}</span>}</Link></li>)}</ul>}
    </details>);
  const stays = (l: Stay[], out = false) => l.map((s) => ({ id: s.id, href: `/staff/requests/${s.id}`, name: s.place, more: [s.guest, s.number, out && `until ${day(s.check_out)}`].filter(Boolean).join(', ') }));
  return (<section aria-label={`Today, ${day(o.day)}`} data-testid="occupancy" className="mb-5"><h2 className="mb-2 font-semibold">Today, {day(o.day)}</h2>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 items-start">
      {box('Check-ins', String(o.arrivals.length), stays(o.arrivals), 'Nobody checks in today.')}
      {box('Check-outs', String(o.departures.length), stays(o.departures), 'Nobody checks out today.')}
      {box('In house', String(o.in_house.length), stays(o.in_house, true), 'No guest is in a place now.')}
      {box('Available tonight', `${o.free.length} of ${o.places}`, o.free.map((x) => ({ id: x.id, href: `/staff/calendar?listing=${x.id}`, name: x.place })), 'Every place is taken tonight.')}
    </div></section>);
}
