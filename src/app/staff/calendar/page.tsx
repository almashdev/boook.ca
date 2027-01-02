import { mayDo } from '@/server/mobile/staff/actions';
import { torontoToday } from '@/lib/toronto-day';
import Link from 'next/link';
import { btn, btn2, Card, Empty, Flash, Head, input, words, Rows } from '@/features/portal/ui';
import { Occupancy, type Tonight } from '@/features/staff/Occupancy';
import { blockAdd, blockRemove } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';
import { day, dayRange } from '@/lib/dates';

type Cal = { from: string; to: string; listings: Array<{ id: string; title: string; late?: Array<{ name: string; error: string | null; last_ok: string | null }>; blocks: Array<{ id: string; from: string; to: string; reason: string }>; stays: Array<{ id: string; number: string; status: string; from: string; to: string; clash: boolean }> }> };
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (s: string, n: number) => iso(new Date(Date.parse(`${s}T00:00:00Z`) + n * 86_400_000));

// The stay calendar: one row per place, one cell per night. A stay holds [check-in, check-out): the check-out day is
// free. Blocks and stays that share a night are marked "clash" in words as well as colour.
type Free = Array<{ id: string; slug: string; title: string; category: string; free: boolean; reason: string | null; next_free: string | null }>;
const WD = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const LOOK = { open: 'bg-[var(--accent)] text-[var(--accent-foreground)]', stay: 'bg-[var(--black)] text-[var(--white)]', block: 'bg-[var(--grey-300)] text-[var(--black)]', none: 'bg-[var(--grey-100)] text-[var(--grey-600)]', clash: 'outline outline-3 -outline-offset-3 outline-red-600' };
const KEY: Array<[string, string]> = [[LOOK.open, 'Open request'], [LOOK.stay, 'Stay'], [LOOK.block, 'Blocked'], [`bg-[var(--white)] ${LOOK.clash}`, 'Clash']];
const WHY: Record<string, string> = { stay: 'A stay', block: 'Blocked on the calendar', feed: 'Booked on a listing site', cleaning: 'Kept for cleaning beside another stay' };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ from?: string; listing?: string; error?: string; ok?: string; in?: string; out?: string }> }) {
  const sp = await searchParams;
  const staff = await requireStaff('/staff/calendar'), may = mayDo(staff.role, 'block_add');
  const from = /^\d{4}-\d{2}-\d{2}$/.test(sp.from ?? '') ? sp.from! : torontoToday();
  const to = addDays(from, 42);
  const listing = /^[0-9a-f-]{36}$/.test(sp.listing ?? '') ? sp.listing! : null;
  const fIn = /^\d{4}-\d{2}-\d{2}$/.test(sp.in ?? '') ? sp.in! : null, fOut = /^\d{4}-\d{2}-\d{2}$/.test(sp.out ?? '') ? sp.out! : null;
  // r44 port (0025): which places are available for a check-in and a check-out, with the reason and when they are available next
  const [cal, free, tonight] = await Promise.all([door<Cal>(staff, 'staff_read', 'calendar', { from, to, ...(listing ? { listing } : {}) }),
    fIn && fOut ? door<Free>(staff, 'staff_read', 'availability', { from: fIn, to: fOut }).catch((e: Error) => e.message) : Promise.resolve(null), door<Tonight>(staff, 'staff_read', 'occupancy')]);
  const days = Array.from({ length: 42 }, (_, i) => addDays(from, i));
  const back = `/staff/calendar?from=${from}${listing ? `&listing=${listing}` : ''}`;
  const go = (f: string | null) => `/staff/calendar${f || listing ? '?' : ''}${[f && `from=${f}`, listing && `listing=${listing}`].filter(Boolean).join('&')}`;
  return (<>
    <Head title="Calendar" lead={`${dayRange(from, addDays(to, -1))}. The day a guest leaves is available for the next one.`}>
      <Link href={go(addDays(from, -28))} className={btn2}>Earlier</Link>
      {sp.from && <Link href={go(null)} className={btn2}>From today</Link>}
      <Link href={go(addDays(from, 28))} className={btn2}>Later</Link>
      {listing && <Link href={`/staff/calendar?from=${from}`} className={btn2}>All places</Link>}
    </Head>
    <Flash sp={sp} />
    <Occupancy o={tonight} />
    <Card title="Which places are available">
      <form method="get" className="flex flex-wrap items-end gap-2">{listing && <input type="hidden" name="listing" value={listing} />}<input type="hidden" name="from" value={from} /><label className="text-xs">Check-in<input type="date" name="in" defaultValue={fIn ?? ''} required className={input} /></label>
        <label className="text-xs">Check-out<input type="date" name="out" defaultValue={fOut ?? ''} required className={input} /></label><button className={btn}>Show</button></form>
      {typeof free === 'string' ? <p role="alert" className="mt-3 text-sm">{free}</p> : free && <Rows id="free-places" className="mt-3 text-sm divide-y divide-[var(--line)]" data-testid="free-places">{free.map((x) => (
        <li key={x.id} className="py-2 flex flex-wrap justify-between gap-2"><span className="font-medium">{x.title}</span>
          <span>{x.free ? <strong>Available</strong> : <>Not available: {WHY[x.reason ?? ''] ?? x.reason}{x.next_free ? `, available next from ${day(x.next_free)}` : ', not in the next 120 days'}</>}</span></li>))}</Rows>}
    </Card>
    <ul className="flex flex-wrap gap-x-4 gap-y-1 mb-4 text-xs text-[var(--text-2)]" aria-label="Colours">{KEY.map(([look, name]) => <li key={name} className="flex items-center gap-1.5"><span className={`w-4 h-4 ${look}`} aria-hidden="true" />{name}</li>)}</ul>
    {cal.listings.length === 0 ? <Empty>The calendar shows real listings. Add the first one in Admin, Listings.</Empty> : cal.listings.map((l) => (
      <Card key={l.id} title={l.title}>
        {l.late?.map((f) => <p key={f.name} role="alert" className="mb-3 text-sm"><strong>The {f.name} calendar does not update.</strong> {f.last_ok ? `Last read ${f.last_ok}.` : 'It was never read.'} {f.error ? `Reason: ${f.error}. ` : ''}Nights booked there may look available here.{staff.role === 'admin' && <> <Link href={`/admin/listings/${l.id}`} className="underline">Change the calendar</Link></>}</p>)}
        <div className="grid gap-px grid-cols-7 lg:grid-cols-[repeat(42,minmax(0,1fr))]" role="img" aria-label={`Nights for ${l.title}: ${l.stays.length} stays, ${l.blocks.length} blocks`}>
          {days.map((d, i) => {
            const stay = l.stays.find((s) => s.from <= d && d < s.to), block = l.blocks.find((b) => b.from <= d && d < b.to);
            const clash = (stay && block) || stay?.clash || l.stays.filter((s) => s.from <= d && d < s.to).length > 1;
            return <div key={d} title={`${day(d)}${stay ? `: ${stay.number} ${words(stay.status)}` : ''}${block ? `: ${block.reason}` : ''}`}
              className={`h-11 leading-tight text-xs flex flex-col items-center justify-center ${i > 6 ? 'max-lg:[&>span:first-child]:hidden' : ''} ${stay ? (['confirmed', 'checked_in', 'checked_out', 'completed'].includes(stay.status) ? LOOK.stay : LOOK.open) : block ? LOOK.block : LOOK.none} ${clash ? LOOK.clash : ''}`}>
              <span>{WD[new Date(`${d}T00:00:00Z`).getUTCDay()]}</span><span className="tabular-nums">{d.endsWith('-01') || i === 0 ? <><span className="lg:hidden">{day(d).slice(0, 3)} </span>{Number(d.slice(8))}</> : Number(d.slice(8))}</span></div>;
          })}
        </div>
        <ul className="text-sm mt-3 space-y-1">
          {l.stays.map((s) => <li key={s.id}><Link href={`/staff/requests/${s.id}`} className="underline font-medium">{s.number}</Link> {words(s.status)}, {dayRange(s.from, s.to)}{s.clash ? <strong className="text-[var(--accent-text)]"> (clash)</strong> : ''}</li>)}
          {l.blocks.map((b) => <li key={b.id} className="flex flex-wrap items-center gap-2">Block: {b.reason}, {dayRange(b.from, b.to)}
            {may && <form action={blockRemove}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="back" value={back} /><button className="underline text-sm min-h-10">Remove block</button></form>}</li>)}
        </ul>
        {may && <details className="mt-3"><summary className="cursor-pointer underline text-sm min-h-10 inline-flex items-center">Block nights</summary><form action={blockAdd} className="mt-1 flex flex-wrap items-end gap-2">
          <input type="hidden" name="listing_id" value={l.id} /><input type="hidden" name="back" value={back} />
          <label className="text-xs">First night<input type="date" name="from" required className={input} /></label>
          <label className="text-xs">Available again on<input type="date" name="to" required className={input} /></label>
          <label className="text-xs">Reason<input name="reason" maxLength={200} placeholder="Owner stay, deep clean, held for a guest" className={input} /></label>
          <button className={btn}>Block nights</button>
        </form></details>}
      </Card>))}
  </>);
}
