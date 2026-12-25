import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge, btn, btn2, Card, Flash, Head, input, when } from '@/features/portal/ui';
import { checkinBook, checkinComplete, checkinSkip } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';
import { day, dayRange } from '@/lib/dates';

type Visit = { id: string; seq: number; due_on: string; status: string; slot_at: string | null; picked_by: string | null; checklist: Record<string, boolean> | null; damage_found: boolean | null; notes: string | null;
  done_at: string | null; closed_reason: string | null; number: string; booking_id: string; check_in: string; check_out: string; guests: number; listing: string; location: string; address: string | null; guest: string | null;
  settings: { checklist: string[]; photo_min: number; place_text: string }; slots: string[]; files: Array<{ id: string; at: string }> };

// One monthly check-in visit on a phone (0055): the time, the photos, the property checklist and what was found.
export default async function CheckinPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const staff = await requireStaff(`/staff/checkins/${id}`);
  const v = await door<Visit | null>(staff, 'staff_read', 'checkin_visit', { id });
  if (!v) notFound();
  const back = `/staff/checkins/${v.id}`;
  const open = v.status === 'due' || v.status === 'booked';
  const short = Math.max(0, v.settings.photo_min - v.files.length);
  return (<>
    <Head title={v.listing} lead={`${v.location}. Visit ${v.seq} of stay ${v.number} (${dayRange(v.check_in, v.check_out)}), due ${day(v.due_on)}.`}><Badge tone={v.status === 'booked' ? 'gold' : v.status === 'done' ? 'dark' : 'plain'}>{v.status}</Badge></Head>
    <Flash sp={await searchParams} />
    <Card title="When">
      <p className="text-sm">{v.slot_at ? `Booked for ${when(v.slot_at)}${v.picked_by === 'guest' ? ', picked by the guest' : ''}.` : 'No time yet. The guest was asked to pick one; you can set it after a call.'}</p>
      {v.address && <p className="text-sm mt-1">Address: {v.address}</p>}
      {staff.role !== 'crew' && <p className="text-sm mt-1"><Link className="underline" href={`/staff/requests/${v.booking_id}`}>Open the stay {v.number}</Link></p>}
      {open && v.slots.length > 0 && <form action={checkinBook} className="flex flex-wrap gap-2 items-end mt-3"><input type="hidden" name="id" value={v.id} /><input type="hidden" name="back" value={back} />
        <label className="text-sm">Set the time<select name="at" className={input} defaultValue={v.slot_at ?? v.slots[0]}>{v.slots.map((s) => <option key={s} value={s}>{when(s)}</option>)}</select></label>
        <button className={btn2}>Save the time</button></form>}
    </Card>
    {open && <Card title={`Photos (${v.files.length}; at least ${v.settings.photo_min})`}>
      {v.files.length > 0 && <ul className="grid grid-cols-3 sm:grid-cols-6 gap-2 mb-3">{v.files.map((f) => <li key={f.id}><a href={`/api/files/${f.id}`} target="_blank" rel="noopener"><Image unoptimized width={240} height={240} src={`/api/files/${f.id}`} alt="Check-in photo" loading="lazy" className="aspect-square w-full object-cover border border-[var(--line)]" /></a></li>)}</ul>}
      <form action="/api/staff/checkin-photo" method="post" encType="multipart/form-data" className="grid gap-2"><input type="hidden" name="id" value={v.id} />
        <label className="text-sm">Photos of each room and anything you found<input type="file" name="photos" accept="image/jpeg,image/png" capture="environment" multiple required className={input} /></label>
        <div><button className={btn2}>Add photos</button></div></form>
    </Card>}
    {open && <Card title="Checklist">
      <form action={checkinComplete} className="grid gap-3"><input type="hidden" name="id" value={v.id} /><input type="hidden" name="back" value={back} />
        {v.settings.checklist.map((item) => <fieldset key={item} className="grid gap-1"><input type="hidden" name="item" value={item} /><legend className="text-sm font-medium">{item}</legend>
          <div className="flex gap-4 text-sm"><label className="flex items-center gap-2"><input type="radio" name={`ok:${item}`} value="yes" required /> Yes</label><label className="flex items-center gap-2"><input type="radio" name={`ok:${item}`} value="no" /> No</label></div></fieldset>)}
        <label className="text-sm flex items-center gap-2"><input type="checkbox" name="damage" /> I found damage</label>
        <label className="text-sm">What you found and where (a No or damage opens a repair for Operations)<textarea name="notes" rows={3} maxLength={2000} className={input} /></label>
        <div><button className={btn} disabled={short > 0} title={short > 0 ? `Add ${short} more photo${short === 1 ? '' : 's'} first` : undefined}>The visit is done</button></div>
        {short > 0 && <p className="text-xs text-[var(--text-2)]">Add {short} more photo{short === 1 ? '' : 's'} first.</p>}</form>
    </Card>}
    {open && <Card title="Not needed this month">
      <form action={checkinSkip} className="flex flex-wrap gap-2 items-end"><input type="hidden" name="id" value={v.id} /><input type="hidden" name="back" value={back} />
        <label className="text-sm grow">Why (kept with the stay)<input name="reason" required minLength={3} maxLength={200} className={input} /></label><button className={btn2}>Skip this visit</button></form>
    </Card>}
    {v.status === 'done' && <Card title="Done" warn={!!v.damage_found}>
      <p className="text-sm">Finished {when(v.done_at)}.{v.damage_found ? ' Damage reported.' : ''}</p>
      {v.checklist && <ul className="text-sm mt-2">{Object.entries(v.checklist).map(([k, ok]) => <li key={k}>{ok ? 'Yes' : 'No'}: {k}</li>)}</ul>}
      {v.notes && <p className="text-sm mt-2 whitespace-pre-line">{v.notes}</p>}</Card>}
    {(v.status === 'skipped' || v.status === 'cancelled') && <Card title={v.status === 'skipped' ? 'Skipped' : 'Cancelled'}><p className="text-sm">{v.closed_reason}</p></Card>}
  </>);
}
