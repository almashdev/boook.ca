import Link from 'next/link';
import type { ReactNode } from 'react';
import { Badge, btn, Card, Empty, Head, input, statusTone, words } from '@/features/portal/ui';
import { door, requireStaff } from '@/server/session';
import { day, dayRange } from '@/lib/dates';

type Found = { q: string; stays: Array<{ id: string; number: string; status: string; check_in: string; check_out: string; place: string; guest: string | null }>;
  guests: Array<{ id: string; name: string | null; phone: string | null; stays: number; last_in: string; stay_id: string }>; places: Array<{ id: string; title: string; status: string; area: string | null; url: string }>;
  owners: Array<{ id: string; name: string | null; company: string | null; status: string; phone: string | null; places: number }>; leads: Array<{ id: string; name: string | null; status: string; source: string; phone: string | null; created_at: string }> };
export const metadata = { title: 'Search' };

// The search box of the portal's header (0140): stays, guests, places, owners and leads in one read. Sales find only the
// leads they may open; a phone number always shows its last 4 digits only.
export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const staff = await requireStaff('/staff/search');
  const q = ((await searchParams).q ?? '').trim().slice(0, 80);
  const f = q.length >= 2 ? await door<Found>(staff, 'staff_read', 'search', { q }) : null;
  const total = f ? f.stays.length + f.guests.length + f.places.length + f.owners.length + f.leads.length : 0;
  const part = (title: string, rows: Array<{ id: string; href: string; name: string; more: string; tag?: ReactNode }>) => rows.length > 0 && (
    <Card title={`${title} (${rows.length === 20 ? 'first 20' : rows.length})`}><ul className="divide-y divide-[var(--line)] -my-2">{rows.map((r) => (
      <li key={r.id}><Link href={r.href} className="flex items-center justify-between gap-3 py-2.5 min-h-11 group"><span className="min-w-0"><span className="font-medium underline">{r.name}</span><span className="block text-sm text-[var(--text-2)]">{r.more}</span></span>{r.tag}</Link></li>))}</ul></Card>);
  const say = (...x: Array<string | null | undefined | false>) => x.filter(Boolean).join(', ');
  return (<>
    <Head title="Search" lead="Stays, guests, places, owners and leads: by name, stay number, email, a whole phone number or its last 4 digits." />
    <form role="search" className="flex gap-2 mb-5 max-w-xl"><input type="search" name="q" defaultValue={q} autoFocus={!q} minLength={2} maxLength={80} required enterKeyHint="search" aria-label="Search" placeholder="Name, BK-10001, email or phone" className={input} /><button className={btn}>Search</button></form>
    {f && total === 0 && <Empty>Nothing matches &quot;{q}&quot;. Try part of the name, the stay number or the last 4 digits of the phone.</Empty>}
    {f && part('Stays', f.stays.map((r) => ({ id: r.id, href: `/staff/requests/${r.id}`, name: r.number, more: say(r.guest, r.place, dayRange(r.check_in, r.check_out)), tag: <Badge tone={statusTone(r.status)}>{words(r.status)}</Badge> })))}
    {f && part('Guests', f.guests.map((r) => ({ id: r.id, href: `/staff/requests/${r.stay_id}`, name: r.name ?? 'Guest', more: say(`${r.stays} ${r.stays === 1 ? 'stay' : 'stays'}`, `latest check-in ${day(r.last_in)}`, r.phone) })))}
    {f && part('Places', f.places.map((r) => ({ id: r.id, href: r.url, name: r.title, more: say(r.area), tag: <Badge>{words(r.status)}</Badge> })))}
    {f && part('Owners', f.owners.map((r) => ({ id: r.id, href: `/staff/owners/${r.id}`, name: r.name ?? r.company ?? 'Owner', more: say(r.company, `${r.places} ${r.places === 1 ? 'property' : 'properties'}`, r.phone), tag: <Badge>{words(r.status)}</Badge> })))}
    {f && part('Leads', f.leads.map((r) => ({ id: r.id, href: `/staff/leads/${r.id}`, name: r.name ?? 'Caller', more: say(words(r.source), day(r.created_at), r.phone), tag: <Badge tone={statusTone(r.status)}>{words(r.status)}</Badge> })))}
  </>);
}
