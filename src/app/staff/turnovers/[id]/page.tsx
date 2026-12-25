import Image from 'next/image';
import Link from 'next/link';
import { mayDo } from '@/server/mobile/staff/actions';
import { notFound } from 'next/navigation';
import { Badge, btn, btn2, Card, Flash, Head, input, when, words } from '@/features/portal/ui';
import { maintAdd, turnoverAssign, turnoverCheck, turnoverDone, turnoverStart } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';
import { clock12, day } from '@/lib/dates';

type Detail = { id: string; status: string; due_at: string; checklist: Array<{ item: string; done: boolean; charge?: string; problem?: boolean; note?: string }>; damage_found: boolean; notes: string | null; started_at: string | null; done_at: string | null;
  assignee_staff_id: string | null; assignee: string | null; booking_id: string; number: string; booking_status: string; check_out: string; check_out_time: string; listing: string; location: string;
  address: string | null; access_code: string | null; access_notes: string | null; min_photos: number; photos: Array<{ id: string; kind: string; at: string }>; crew: Array<{ id: string; name: string; role: string }> | null; role: string };

// One turnover on a phone: where, how to get in, the checklist, the photos and the damage report. Built for 375 px.
export default async function TurnoverPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const staff = await requireStaff(`/staff/turnovers/${id}`);
  const t = await door<Detail | null>(staff, 'staff_read', 'turnover', { id });
  if (!t) notFound();
  const back = `/staff/turnovers/${t.id}`;
  const works = mayDo(t.role, 'turnover_start');   // the crew and Operations do the work; Guest support looks
  const ticked = t.checklist.filter((c) => c.done).length;
  const checkouts = t.photos.filter((p) => p.kind === 'checkout_photo').length;
  return (<>
    <Head title={t.listing} lead={`${t.location}. Guests of ${t.number} leave ${day(t.check_out)}, ${clock12(t.check_out_time)} Ready by ${when(t.due_at)}`}><Badge tone={t.status === 'started' ? 'gold' : t.status === 'done' ? 'dark' : 'plain'}>{words(t.status)}</Badge></Head>
    <Flash sp={await searchParams} />
    <Card title="Getting in">
      <dl className="text-sm divide-y divide-[var(--line)]">{([['Address', t.address], ['Access code', t.access_code], ['How to get in', t.access_notes], ['Crew', t.assignee ?? 'Nobody yet']] as Array<[string, string | null]>)
        .filter(([, v]) => v).map(([k, v]) => <div key={k} className="py-2 flex justify-between gap-4"><dt className="text-[var(--text-2)]">{k}</dt><dd className="font-medium text-right whitespace-pre-line">{v}</dd></div>)}</dl>
      {t.role !== 'crew' && <p className="text-sm mt-3"><Link href={`/staff/requests/${t.booking_id}`} className="underline">Open the stay {t.number}</Link></p>}
    </Card>
    {mayDo(t.role, 'turnover_assign') && t.crew && t.status !== 'done' && <Card title="Give the job">
      <form action={turnoverAssign} className="flex flex-wrap gap-2 items-end"><input type="hidden" name="id" value={t.id} /><input type="hidden" name="back" value={back} />
        <label className="text-sm">Crew<select name="staff_id" defaultValue={t.assignee_staff_id ?? ''} className={input}><option value="">Nobody</option>{t.crew.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <button className={btn2}>Save</button></form>
      <p className="text-xs text-[var(--text-2)] mt-2">The crew member gets an email with the place and the time.</p></Card>}
    {works && t.status === 'open' && <Card title="Start">
      <form action={turnoverStart}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="back" value={back} /><button className={btn} data-guide="turnover-start">Start the turnover</button></form>
      <p className="text-xs text-[var(--text-2)] mt-2">Start once the guests have left. It checks the stay out if nobody has yet.</p></Card>}
    {t.status !== 'open' && <Card title={`Checklist (${ticked} of ${t.checklist.length})`}>
      <ul className="divide-y divide-[var(--line)]">{t.checklist.map((c, i) => <li key={i} className="py-2 flex items-center justify-between gap-3">
        <span className={`min-w-0 break-words ${c.done && !c.problem ? 'line-through text-[var(--text-2)]' : ''}`}>{c.item}{c.problem && <> <Badge tone="warn">problem</Badge> {c.note}</>}</span>
        {works && t.status === 'started' && <div className="flex flex-wrap gap-2 justify-end">
          <form action={turnoverCheck}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="back" value={back} /><input type="hidden" name="i" value={i} /><input type="hidden" name="done" value={c.done ? 'false' : 'true'} />
            <button className={c.done ? btn2 : btn} data-guide="turnover-tick" aria-label={`${c.done ? 'Untick' : 'Tick'}: ${c.item}`}>{c.done ? 'Undo' : 'Done'}</button></form>
          {c.charge && !c.problem && <details><summary className={`${btn2} cursor-pointer list-none`}>A problem</summary>
            <form action={turnoverCheck} className="mt-2 grid gap-2"><input type="hidden" name="id" value={t.id} /><input type="hidden" name="back" value={back} /><input type="hidden" name="i" value={i} /><input type="hidden" name="problem" value="true" />
              <label className="text-sm">What you found (the guest reads it)<input name="note" required minLength={5} maxLength={300} className={input} /></label><button className={btn}>Save the problem</button></form></details>}</div>}</li>)}</ul>
      {t.checklist.some((c) => c.charge) && <p className="text-xs text-[var(--text-2)] mt-2">A problem on a line proposes the charge to Finance when you finish, with this checklist and your photos as the evidence. Take a photo of what you found.</p>}</Card>}
    {t.status !== 'open' && <Card title={`Photos (${t.photos.length}; at least ${t.min_photos})`}>
      {t.photos.length > 0 && <ul className="grid grid-cols-3 sm:grid-cols-6 gap-2 mb-3">{t.photos.map((p) => <li key={p.id}><a href={`/api/files/${p.id}`} target="_blank" rel="noopener"><Image unoptimized width={240} height={240} src={`/api/files/${p.id}`} alt={p.kind === 'damage_photo' ? 'Damage photo' : 'Check-out photo'} loading="lazy" className="aspect-square w-full object-cover border border-[var(--line)]" /></a>{p.kind === 'damage_photo' && <Badge tone="warn">damage</Badge>}</li>)}</ul>}
      {works && t.status === 'started' && <form action="/api/staff/turnover-photo" method="post" encType="multipart/form-data" className="grid gap-2">
        <input type="hidden" name="id" value={t.id} />
        <label className="text-sm">Photos of every room as you leave it<input type="file" name="photos" accept="image/jpeg,image/png" capture="environment" multiple required className={input} /></label>
        <label className="text-sm flex items-center gap-2"><input type="checkbox" name="kind" value="damage_photo" /> These show damage</label>
        <div><button className={btn2}>Add photos</button></div></form>}
      {t.status === 'started' && checkouts < t.min_photos && <p className="text-xs text-[var(--text-2)] mt-2">{t.min_photos - Math.min(checkouts, t.min_photos)} more photo{t.min_photos - checkouts === 1 ? '' : 's'} needed.</p>}</Card>}
    {works && t.status === 'started' && <Card title="Finish">
      <form action={turnoverDone} className="grid gap-2"><input type="hidden" name="id" value={t.id} /><input type="hidden" name="back" value={back} />
        <label className="text-sm flex items-center gap-2"><input type="checkbox" name="damage" /> I found damage or something missing</label>
        <label className="text-sm">What and where (needed with damage; add a damage photo above)<textarea name="notes" rows={3} maxLength={2000} className={input} /></label>
        <div><button className={btn}>The place is ready</button></div></form></Card>}
    {t.status !== 'open' && <Card title="Report a repair">
      <form action={maintAdd} className="grid gap-2"><input type="hidden" name="turnover_id" value={t.id} /><input type="hidden" name="back" value={back} />
        <label className="text-sm">What needs fixing (a dripping tap, a broken blind, a light out)<input name="title" required minLength={3} maxLength={160} className={input} /></label>
        <label className="text-sm">How urgent<select name="priority" defaultValue="normal" className={input}><option value="urgent">Urgent: the next guests cannot use it</option><option value="normal">Normal</option><option value="low">Low</option></select></label>
        <div><button className={btn2}>Send to Operations</button></div></form></Card>}
    {t.status === 'done' && <Card title="Done" warn={t.damage_found}><p className="text-sm">Finished {when(t.done_at)}.{t.damage_found ? ' Damage reported; Finance decides the charge.' : ' No damage reported.'}</p>{t.notes && <p className="text-sm mt-2 whitespace-pre-line">{t.notes}</p>}</Card>}
  </>);
}
