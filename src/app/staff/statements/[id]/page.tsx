import { notFound, redirect } from 'next/navigation';
import { btn, btn2, Card, Flash, input } from '@/features/portal/ui';
import { StatementView, type Statement } from '@/features/owner/StatementView';
import { statementSend, statementVoid } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';

// One statement as the owner will read it, with Send (Finance) and Void.
export default async function StatementPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const staff = await requireStaff(`/staff/statements/${id}`);
  if (staff.role !== 'finance' && staff.role !== 'admin') redirect('/staff');
  const [sp, s] = await Promise.all([searchParams, door<Statement | null>(staff, 'staff_read', 'statement', { id })]);
  if (!s) notFound();
  const back = `/staff/statements/${id}`;
  return (<>
    <Flash sp={sp} />
    {s.status === 'draft' && <Card title="Check and send">
      <p className="text-sm mb-2">Check each stay, the fee, the expenses and the total. Sending emails the owner, keeps it in their account and queues the payout for the amount.</p>
      <form action={statementSend} className="grid gap-2 max-w-xl"><input type="hidden" name="id" value={s.id} /><input type="hidden" name="back" value={back} />
        <label className="text-sm">Note to the owner (optional)<textarea name="note" rows={2} maxLength={1000} className={input} /></label><div><button className={btn}>Send to the owner</button></div></form></Card>}
    {s.status !== 'void' && <Card title="Void"><form action={statementVoid} className="flex flex-wrap gap-2 items-end"><input type="hidden" name="id" value={s.id} /><input type="hidden" name="back" value={back} />
      <label className="text-sm">Reason<input name="reason" required minLength={5} className={input} /></label><button className={btn2}>Void this statement</button></form>
      <p className="text-xs mt-2">A statement whose payout was sent cannot be voided; put the difference on next month&apos;s statement.</p></Card>}
    <StatementView s={s} back="/staff/statements" />
  </>);
}
