import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge, btn, btn2, Card, Flash, Head, input, when } from '@/features/portal/ui';
import { issueUpdate, maintAdd } from '@/server/actions/staff';
import { phoneWords } from '@/lib/phone';
import { door, requireStaff } from '@/server/session';
import { dayRange } from '@/lib/dates';

type Issue = { id: string; booking_id: string; number: string; listing_id: string; listing: string; guest: string | null; phone: string | null; email: string | null; check_in: string; check_out: string; label: string; urgent: boolean;
  on_arrival: boolean; status: string; body: string; reply: string | null; at: string; resolved_at: string | null; by: string | null; photos: string[]; repair: { id: string; status: string } | null };
// One reported problem: what the guest wrote, their photos, the answer and, when the place needs work, a repair job.
export default async function IssuePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const staff = await requireStaff(`/staff/issues/${id}`);
  const i = await door<Issue | null>(staff, 'staff_read', 'issue', { id });
  if (!i) notFound();
  const back = `/staff/issues/${i.id}`;
  return (<>
    <Head title={i.label} lead={`${i.listing}, stay ${i.number} (${dayRange(i.check_in, i.check_out)}). Reported ${when(i.at)}${i.on_arrival ? ', found on arrival' : ''}.`}>{i.urgent && <Badge tone="warn">urgent</Badge>}<Badge>{i.status}</Badge></Head>
    <Flash sp={await searchParams} />
    <Card title="What the guest wrote"><p className="text-sm whitespace-pre-line">{i.body}</p>
      {i.photos.length > 0 && <ul className="grid grid-cols-3 sm:grid-cols-6 gap-2 mt-3">{i.photos.map((p) => <li key={p}><a href={`/api/files/${p}`} target="_blank" rel="noopener"><Image unoptimized width={240} height={240} src={`/api/files/${p}`} alt="Photo from the guest" loading="lazy" className="aspect-square w-full object-cover border border-[var(--line)]" /></a></li>)}</ul>}
      <p className="text-sm mt-3">{i.guest ?? 'Guest'}{i.phone ? `, ${phoneWords(i.phone)}` : ''}{i.email ? `, ${i.email}` : ''}. <Link href={`/staff/requests/${i.booking_id}`} className="underline">Open the stay</Link></p></Card>
    {i.reply && <Card title="Last answer"><p className="text-sm whitespace-pre-line">{i.reply}</p><p className="text-xs text-[var(--text-2)] mt-1">{i.by ?? ''}{i.resolved_at ? `, fixed ${when(i.resolved_at)}` : ''}</p></Card>}
    {i.status !== 'resolved' && <Card title="Answer the guest">
      <form action={issueUpdate} className="grid gap-2"><input type="hidden" name="id" value={i.id} /><input type="hidden" name="back" value={back} />
        <label className="text-sm">Your answer (the guest reads it on their stay page and by email)<textarea name="reply" required minLength={5} maxLength={1000} rows={3} className={input} /></label>
        <div className="flex flex-wrap gap-2"><button name="status" value="working" className={btn2}>Send: we are on it</button><button name="status" value="resolved" className={btn}>Send: it is fixed</button></div></form>
      {i.urgent && !i.reply && <p className="text-xs text-[var(--text-2)] mt-2">The first answer to an urgent problem is also texted to the guest from the shared line. Call them too if you can.</p>}</Card>}
    <Card title="Repair">{i.repair ? <p className="text-sm">A repair job is {i.repair.status}. <Link href={`/staff/maintenance?id=${i.repair.id}`} className="underline">Open Maintenance</Link></p> : (
      <form action={maintAdd} className="grid sm:grid-cols-3 gap-2 items-end"><input type="hidden" name="issue_id" value={i.id} /><input type="hidden" name="back" value={back} />
        <label className="text-sm sm:col-span-2">What needs doing<input name="title" required minLength={3} maxLength={160} defaultValue={i.label} className={input} /></label>
        <label className="text-sm">How urgent<select name="priority" className={input}><option value="urgent">Urgent</option><option value="normal">Normal</option><option value="low">Low</option></select></label>
        <div><button className={btn2}>Make a repair job</button></div></form>)}</Card>
  </>);
}
