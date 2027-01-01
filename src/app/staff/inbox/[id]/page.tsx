import { stop } from '@almash/kit/time';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge, btn, btn2, Card, Flash, Head, input, when } from '@/features/portal/ui';
import { chatClose, chatReply } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';
import { dayRange } from '@/lib/dates';
import { answerGoes } from '@/lib/chat-answer';

type Thread = { id: string; status: string; name: string; email: string | null; mail_ok: boolean; page: string | null; created_at: string; assignee: string | null;
  booking: { id: string; number: string; listing: string; check_in: string; check_out: string; status: string } | null; messages: Array<{ id: number; author: string; body: string; at: string; by: string | null }> };
// One conversation. A reply shows in the visitor's chat box at once; a guest with a stay also gets it by email (at most
// one email per half hour), and a visitor who left an email and the page gets it by email.
export default async function ThreadPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const staff = await requireStaff(`/staff/inbox/${id}`);
  const t = await door<Thread | null>(staff, 'staff_read', 'thread', { id });
  if (!t) notFound();
  const back = `/staff/inbox/${t.id}`;
  return (<>
    <Head title={t.name} lead={t.booking ? `Stay ${t.booking.number} at ${t.booking.listing}, ${dayRange(t.booking.check_in, t.booking.check_out)}.` : `Site chat${t.page ? ` from ${t.page}` : ''}, started ${stop(when(t.created_at))}${t.email ? ` Email: ${t.email}.` : ' No email left.'}`}><Badge>{t.status}</Badge></Head>
    <Flash sp={await searchParams} />
    {t.booking && <p className="text-sm mb-3"><Link href={`/staff/requests/${t.booking.id}`} className="underline">Open the stay</Link></p>}
    <Card><ol className="space-y-3 text-sm">{t.messages.map((m) => <li key={m.id} className={m.author === 'guest' ? '' : 'text-right'}>
      <span className={`inline-block max-w-[85%] px-3 py-2 text-left whitespace-pre-line ${m.author === 'staff' ? 'bg-[var(--black)] text-[var(--white)]' : m.author === 'system' ? 'bg-[var(--bg)] border border-[var(--black)]' : 'bg-[var(--grey-50)] border border-[var(--line)]'}`}>{m.body}</span>
      <span className="block text-xs text-[var(--text-2)] mt-1">{m.author === 'staff' ? m.by ?? 'Staff' : m.author === 'system' ? 'Automatic answer' : t.name}, {when(m.at)}</span></li>)}</ol></Card>
    <Card title="Reply">
      <p className="text-sm text-[var(--text-2)] mb-2">{answerGoes(t)}</p>
      <form action={chatReply} className="grid gap-2"><input type="hidden" name="id" value={t.id} /><input type="hidden" name="back" value={back} />
        <label className="text-sm">Your reply (sign with your own name only)<textarea name="body" required maxLength={2000} rows={3} className={input} /></label>
        <div><button className={btn}>Send</button></div></form>
      {t.status !== 'closed' && <form action={chatClose} className="mt-3"><input type="hidden" name="id" value={t.id} /><input type="hidden" name="back" value={back} /><button className={btn2}>Close the chat</button>
        <p className="text-xs text-[var(--text-2)] mt-1">A visitor who left an email gets a copy of the chat. An answered chat with no message for a day closes by itself.</p></form>}</Card>
  </>);
}
