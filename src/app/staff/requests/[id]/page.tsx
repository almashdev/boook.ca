import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge, btn, btn2, Card, Flash, Head, input, statusTone, when, words } from '@/features/portal/ui';
import { dollars } from '@/lib/money';
import { bookingNote, bookingStatus } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';

type Detail = { id: string; number: string; status: string; check_in: string; check_out: string; guests: number; purpose: string | null; message: string | null; placed_at: string; answered_at: string | null; estimate_cents: number; staff_reply: string | null;
  listing: { id: string; slug: string; title: string; max_guests: number }; customer: { name: string | null; email: string | null; phone: string | null; kind: string }; lead_id: string | null;
  conflicts: Array<{ kind: string; label: string; from: string; to: string; status?: string; id: string }>; notes: Array<{ at: string; body: string; author: string | null; via: string }> };
const NEXT: Record<string, Array<[string, string]>> = { requested: [['confirmed', 'Confirm the dates'], ['needs_info', 'Ask the guest a question'], ['declined', 'Decline'], ['cancelled', 'Cancel']],
  needs_info: [['confirmed', 'Confirm the dates'], ['requested', 'Back to new'], ['declined', 'Decline'], ['cancelled', 'Cancel']], confirmed: [['completed', 'Mark the stay complete'], ['cancelled', 'Cancel the stay']] };

export default async function RequestPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const staff = await requireStaff(`/staff/requests/${id}`);
  const r = await door<Detail | null>(staff, 'staff_read', 'request', { id });
  if (!r) notFound();
  const back = `/staff/requests/${r.id}`;
  return (<>
    <Head title={`Stay request ${r.number}`} lead={`${r.listing.title}, asked ${when(r.placed_at)}`}><Badge tone={statusTone(r.status)}>{words(r.status)}</Badge></Head>
    <Flash sp={await searchParams} />
    {r.conflicts.length > 0 && <Card title="These dates clash" warn>
      <ul className="list-disc pl-5 text-sm">{r.conflicts.map((c) => <li key={c.id}>{c.kind === 'block' ? 'Calendar block' : 'Stay'} <strong>{c.label}</strong>{c.status ? ` (${words(c.status)})` : ''}: {c.from} to {c.to}</li>)}</ul>
      <p className="text-sm mt-2">Move the dates with the guest, remove the block on the <Link href={`/staff/calendar?listing=${r.listing.id}`} className="underline">calendar</Link>, or decline. A clashing stay cannot be confirmed.</p></Card>}
    <div className="grid lg:grid-cols-2 gap-4">
      <Card title="The request">
        <dl className="text-sm divide-y divide-gray-100">{([['Place', r.listing.title], ['Check-in', r.check_in], ['Check-out', r.check_out], ['Guests', `${r.guests} (sleeps ${r.listing.max_guests})`], ['Estimate', dollars(r.estimate_cents)], ['Purpose', r.purpose ?? ''], ['Message', r.message ?? '']] as Array<[string, string]>)
          .filter(([, v]) => v).map(([k, v]) => <div key={k} className="py-2 flex justify-between gap-4"><dt className="text-gray-600">{k}</dt><dd className="font-medium text-right whitespace-pre-line">{v}</dd></div>)}</dl>
        <p className="mt-3 text-sm"><Link href={`/staff/calendar?listing=${r.listing.id}`} className="underline">Open the calendar for this place</Link> · <Link href={`/book/${r.listing.slug}`} className="underline">Public page</Link></p>
      </Card>
      <Card title="The guest">
        <dl className="text-sm divide-y divide-gray-100">{([['Name', r.customer.name ?? ''], ['Email', r.customer.email ?? ''], ['Phone', r.customer.phone ?? '']] as Array<[string, string]>).filter(([, v]) => v).map(([k, v]) => <div key={k} className="py-2 flex justify-between gap-4"><dt className="text-gray-600">{k}</dt><dd className="font-medium">{v}</dd></div>)}</dl>
        {r.lead_id && <p className="mt-3 text-sm"><Link href={`/staff/leads/${r.lead_id}`} className="underline">Open the lead</Link></p>}
      </Card>
    </div>
    {NEXT[r.status] && <Card title="Answer">
      <form action={bookingStatus} className="grid gap-3 max-w-2xl">
        <input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} />
        <label className="text-sm font-medium" htmlFor="reply">Message to the guest (goes in the email; needed when you ask a question)</label>
        <textarea id="reply" name="reply" rows={3} className={input} defaultValue="" />
        <div className="flex flex-wrap gap-2">{NEXT[r.status]!.map(([v, label], i) => <button key={v} name="status" value={v} className={i === 0 ? btn : btn2}>{label}</button>)}</div>
        <p className="text-xs text-gray-600">The guest gets a BOOOK email for confirm, question, decline and cancel. Offers and payment arrive with the next release.</p>
      </form></Card>}
    {r.staff_reply && <Card title="Last message to the guest"><p className="text-sm whitespace-pre-line">{r.staff_reply}</p></Card>}
    <Card title="Notes (staff only)">
      {r.notes.length > 0 && <ul className="divide-y divide-gray-100 mb-3 text-sm">{r.notes.map((n) => <li key={n.at} className="py-2"><p className="whitespace-pre-line">{n.body}</p><p className="text-xs text-gray-500">{n.author ?? 'Staff'}, {when(n.at)}{n.via === 'hub' ? ', from the hub' : ''}</p></li>)}</ul>}
      <form action={bookingNote} className="grid gap-2 max-w-2xl"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} />
        <label className="text-sm font-medium" htmlFor="note">Add a note</label><textarea id="note" name="text" rows={2} required maxLength={2000} className={input} /><div><button className={btn2}>Save note</button></div></form>
    </Card>
  </>);
}
