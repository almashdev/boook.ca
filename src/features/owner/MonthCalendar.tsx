import Link from 'next/link';
import { monthName } from '@/lib/clock';
import { dayRange } from '@/lib/dates';
import { monthAdd } from '@/lib/performance';
import { ownStayCancel } from '@/server/actions/owner';

// One month of a property: guest stays, the owner's own nights and nights that are not available, as bars across the
// weeks and as a list. A night belongs to the day it starts on.
export interface Span { from: string; to: string; kind: 'stay' | 'own' | 'block'; label: string; id?: string | null; number?: string; nights?: number; guests?: number; can_remove: boolean }
export interface CalendarView { month: string; listing_id: string; today: string; limits: { on: boolean; max_nights: number; max_per_year: number | null }; spans: Span[] }
const TONE = { stay: 'bg-[#0A0A0A] text-white', own: 'bg-[#C9A84C] text-[#0A0A0A]', block: 'bg-gray-200 text-[#0A0A0A]' } as const, KEY: Array<[Span['kind'], string]> = [['stay', 'Guest stay'], ['own', 'Your own nights'], ['block', 'Not available']];
export function MonthCalendar({ c, base }: { c: CalendarView; base: string }) {
  const [y, m] = c.month.split('-').map(Number) as [number, number], days = new Date(Date.UTC(y, m, 0)).getUTCDate(), lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const iso = (d: number) => `${c.month}-${String(d).padStart(2, '0')}`, on = (d: number) => c.spans.find((s) => s.from <= iso(d) && s.to > iso(d));
  const nav = 'px-3 py-2 min-h-11 border border-[#0A0A0A] bg-white text-sm font-medium inline-flex items-center';
  return (<div data-testid="owner-month">
    <div className="flex items-center justify-between gap-2 mb-3"><Link className={nav} href={`${base}?month=${monthAdd(c.month, -1)}#calendar`} scroll={false}><span aria-hidden="true">&lt;</span><span className="sr-only">{monthName(monthAdd(c.month, -1))}</span></Link>
      <h3 className="font-semibold text-lg">{monthName(c.month)}</h3><Link className={nav} href={`${base}?month=${monthAdd(c.month, 1)}#calendar`} scroll={false}><span aria-hidden="true">&gt;</span><span className="sr-only">{monthName(monthAdd(c.month, 1))}</span></Link></div>
    <table className="w-full table-fixed border-collapse text-sm"><caption className="sr-only">{monthName(c.month)}, night by night</caption>
      <thead><tr>{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <th key={d} scope="col" className="py-1 text-xs font-medium text-gray-600">{d}</th>)}</tr></thead>
      <tbody>{Array.from({ length: Math.ceil((lead + days) / 7) }, (_, w) => <tr key={w}>{Array.from({ length: 7 }, (_, i) => {
        const d = w * 7 + i - lead + 1; if (d < 1 || d > days) return <td key={i} className="border border-gray-100 bg-gray-50" />;
        const s = on(d), first = s && (s.from === iso(d) || d === 1 || i === 0), today = iso(d) === c.today;
        return <td key={i} aria-current={today ? 'date' : undefined} className={`border border-gray-200 h-14 align-top p-0 ${iso(d) < c.today ? 'text-gray-500' : ''}`}>
          <span className={`block px-1 text-xs sm:text-sm ${today ? 'font-bold underline' : ''}`}>{d}</span>
          {s && <span className={`block h-6 leading-6 px-1 text-xs truncate ${TONE[s.kind]}`} title={`${s.label}, ${dayRange(s.from, s.to)}`}>{first ? <span className="hidden sm:inline" aria-hidden="true">{s.label}</span> : null}<span className="sr-only">{KEY.find(([k]) => k === s.kind)![1]}</span></span>}</td>; })}</tr>)}</tbody></table>
    <ul className="flex flex-wrap gap-4 text-sm mt-2">{KEY.map(([k, w]) => <li key={k} className="flex items-center gap-2"><span aria-hidden="true" className={`inline-block w-4 h-4 ${TONE[k]}`} />{w}</li>)}</ul>
    {c.spans.length === 0 ? <p className="text-gray-600 mt-3">Nothing booked or blocked in this month.</p> : (
      <ul className="grid gap-1 mt-3 text-sm">{c.spans.map((s) => <li key={`${s.kind}${s.from}${s.to}`} className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 min-h-11"><span><strong>{dayRange(s.from, s.to)}</strong>: {s.label}{s.kind === 'stay' ? `, ${s.nights} night${s.nights === 1 ? '' : 's'}, ${s.guests} guest${s.guests === 1 ? '' : 's'}` : s.kind === 'own' && s.label !== 'Your own stay' ? ' (your own nights)' : ''}</span>
        {s.can_remove && s.id && <form action={ownStayCancel}><input type="hidden" name="listing_id" value={c.listing_id} /><input type="hidden" name="id" value={s.id} /><button className="underline min-h-11">Free these nights</button></form>}</li>)}</ul>)}
  </div>);
}
