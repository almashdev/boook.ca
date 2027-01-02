'use client';
import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { day } from '@/lib/dates';

// The availability calendar of a place: press the check-in day, then the check-out day. Taken nights are struck through
// and can still be pressed, so a guest can ask to be told when they open. Arrow keys move a day or a week, Page Up and
// Page Down a month. `days`: whole days are rented (a boat, a car with a driver), so the last day is part of it and one
// day is enough. `known` false: nobody told us the available days, so the calendar claims nothing. All in calendar dates (UTC), never in the browser's own time zone.
const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const plus = (s: string, n: number) => { const d = utc(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const firstOf = (s: string, months = 0) => { const d = utc(s); return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1))); };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = [['Su', 'Sunday'], ['Mo', 'Monday'], ['Tu', 'Tuesday'], ['We', 'Wednesday'], ['Th', 'Thursday'], ['Fr', 'Friday'], ['Sa', 'Saturday']] as const;

export function RangeCalendar({ from, to, taken, today, days: whole = false, known = true, label = 'Available and taken nights', onChange }: { from: string; to: string; taken: Array<[string, string]>; today: string; days?: boolean; known?: boolean; label?: string; onChange: (from: string, to: string) => void }) {
  const [month, setMonth] = useState(firstOf(from || today));
  const [focus, setFocus] = useState(from || today);
  const grid = useRef<HTMLDivElement>(null);
  const last = plus(today, 730);
  const isTaken = (d: string) => taken.some(([a, b]) => d >= a && d < b);
  const days = Array.from({ length: utc(plus(firstOf(month, 1), -1)).getUTCDate() }, (_, i) => plus(month, i));
  const stop = days.includes(focus) && focus >= today ? focus : days.find((d) => d >= today) ?? days[0]!;
  const [start, end, inside] = whole ? ['first day', 'last day', 'one of your days'] : ['check-in', 'check-out', 'in your stay'];
  const pick = (d: string) => { setFocus(d); if (!from || to || d <= from) onChange(d, ''); else onChange(from, d); };
  const go = (d: string) => {
    const n = d < today ? today : d > last ? last : d;
    setFocus(n); setMonth(firstOf(n));
    requestAnimationFrame(() => grid.current?.querySelector<HTMLButtonElement>(`[data-day="${n}"]`)?.focus());
  };
  const keys = (e: React.KeyboardEvent, d: string) => {
    const next = { ArrowLeft: plus(d, -1), ArrowRight: plus(d, 1), ArrowUp: plus(d, -7), ArrowDown: plus(d, 7), PageUp: plus(firstOf(d, -1), utc(d).getUTCDate() - 1), PageDown: plus(firstOf(d, 1), utc(d).getUTCDate() - 1) }[e.key];
    if (next) { e.preventDefault(); go(next); }
  };
  const arrow = 'w-11 h-11 inline-flex items-center justify-center border border-gray-300 disabled:opacity-30';
  return (
    <div role="group" aria-label={label} data-testid="calendar">
      <div className="flex items-center justify-between mb-2">
        <button type="button" className={arrow} aria-label="Month before" disabled={month <= firstOf(today)} title={month <= firstOf(today) ? 'This is the first month you can book.' : undefined} onClick={() => setMonth(firstOf(month, -1))}><ChevronLeft className="w-5 h-5" aria-hidden="true" /></button>
        <p className="font-semibold" aria-live="polite">{MONTHS[utc(month).getUTCMonth()]} {month.slice(0, 4)}</p>
        <button type="button" className={arrow} aria-label="Next month" disabled={month >= firstOf(last)} title={month >= firstOf(last) ? 'Dates open two years ahead.' : undefined} onClick={() => setMonth(firstOf(month, 1))}><ChevronRight className="w-5 h-5" aria-hidden="true" /></button>
      </div>
      <div className="grid grid-cols-7 text-center text-xs text-gray-600 mb-1">{DAYS.map(([s, l]) => <span key={s}><span aria-hidden="true">{s}</span><span className="sr-only">{l}</span></span>)}</div>
      <div ref={grid} className="grid grid-cols-7 gap-y-1">
        {days.map((d, i) => {
          const past = d < today, gone = !past && isTaken(d), edge = d === from || d === to, mid = !!from && !!to && d > from && d < to;
          const word = d === from ? `, ${start}` : d === to ? `, ${end}` : mid ? `, ${inside}` : gone ? ', taken' : past ? ', past' : known ? ', available' : '';
          return <button key={d} type="button" data-day={d} disabled={past} title={past ? 'This day has passed.' : undefined} tabIndex={d === stop ? 0 : -1} aria-pressed={edge || mid} aria-label={`${day(d)}${word}`}
            onClick={() => pick(d)} onKeyDown={(e) => keys(e, d)} style={i === 0 ? { gridColumnStart: utc(d).getUTCDay() + 1 } : undefined}
            className={`h-11 whitespace-nowrap text-[min(0.875rem,4.5vw)] ${edge ? 'bg-[#0A0A0A] text-white font-bold' : mid ? 'bg-[#F3E9C9] text-[#0A0A0A]' : past ? 'text-gray-300' : gone ? 'text-gray-500 line-through bg-gray-100' : 'text-[#0A0A0A] hover:bg-[#F5F3F0]'}`}>{Number(d.slice(8))}</button>;
        })}
      </div>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600 mt-2">{known && <span><s aria-hidden="true" className="bg-gray-100 px-1">12</s> Taken</span>}<span><span aria-hidden="true" className="bg-[#0A0A0A] text-white px-1">12</span> Your {start} and {end}</span></p>
    </div>
  );
}
