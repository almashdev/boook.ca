import { Badge, btn, btn2, Card, Empty, Flash, Head, input, Table, when, words, Rows } from '@/features/portal/ui';
import { dollars } from '@/lib/money';
import { LookButton } from '@/features/look/LookButton';
import { commissionDecide, partnerAdd, partnerNewKey, partnerUpdate } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';

type P = { partners: Array<{ id: string; name: string; business: string | null; email: string; kind: string; code: string; status: string; guest_pct: number; signed: boolean; leads: number; earned_cents: number }>;
  commissions: Array<{ id: string; partner: string; kind: string; number: string | null; amount_cents: number; status: string; at: string; signed: boolean; payout: string | null }>;
  applications: Array<{ id: string; name: string | null; email: string | null; detail: Record<string, string>; message: string | null; at: string; form: string }> };
// Referral partners: applications (Sales), commissions to check (Finance), and each partner's terms (Admin).
export default async function Partners({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireStaff('/staff/partners');
  const [sp, d] = await Promise.all([searchParams, door<P>(staff, 'staff_read', 'partners')]);
  const sales = staff.role === 'sales' || staff.role === 'admin', fin = staff.role === 'finance' || staff.role === 'admin';
  return (<>
    <Head title="Referral partners" lead="Guests and owners who use a partner's link are theirs. Finance checks each commission." />
    <Flash sp={sp} />
    {sales && <Card title={`Applications (${d.applications.length})`}>
      {d.applications.length === 0 ? <Empty>No open applications.</Empty> : <Rows id="partner-applications" className="grid gap-3">{d.applications.map((a) => <li key={a.id} className="border border-[var(--line)] p-3">
        <p className="font-semibold">{a.name} <span className="text-sm font-normal">{a.email}, {when(a.at)}{a.form === 'concierge_partner' ? ', concierge form' : ''}</span></p>
        <p className="text-sm">{[a.detail.business, a.detail.kind, a.detail.audience].filter(Boolean).join('. ')}{a.message ? `. ${a.message}` : ''}</p>
        <form action={partnerAdd} className="flex flex-wrap gap-2 items-end mt-2"><input type="hidden" name="lead_id" value={a.id} /><input type="hidden" name="back" value="/staff/partners" />
          <label className="text-sm">Kind<select name="kind" className={input}><option value="agent">Agent</option><option value="cleaner">Cleaner</option><option value="concierge">Concierge</option><option value="host">Host</option><option value="other">Other</option></select></label>
          <button className={btn}>Make them a partner</button></form></li>)}</Rows>}
      <details className="mt-3"><summary className="cursor-pointer text-sm font-medium">Add a partner who did not apply online</summary>
        <form action={partnerAdd} className="grid sm:grid-cols-3 gap-2 mt-2 items-end"><input type="hidden" name="back" value="/staff/partners" />
          <label className="text-sm">Name<input name="name" required className={input} /></label><label className="text-sm">Email<input name="email" type="email" required className={input} /></label><label className="text-sm">Phone<input name="phone" type="tel" className={input} /></label>
          <label className="text-sm">Business<input name="business" className={input} /></label><label className="text-sm">Kind<select name="kind" className={input}><option value="agent">Agent</option><option value="cleaner">Cleaner</option><option value="concierge">Concierge</option><option value="host">Host</option><option value="other">Other</option></select></label>
          <div><button className={btn}>Add the partner</button></div></form></details></Card>}
    <Card title="Commissions">
      {d.commissions.length === 0 ? <Empty>No commissions yet.</Empty> : (
        <Table head={['Partner', 'For', 'Amount', 'State', 'When', '']}>{d.commissions.map((c) => (
          <tr key={c.id} className="border-b border-[var(--line)]"><td className="p-3">{c.partner}</td><td className="p-3">{c.kind === 'stay' ? `Stay ${c.number}` : 'An owner went live'}</td><td className="p-3">{dollars(c.amount_cents, true)}</td>
            <td className="p-3"><Badge tone={c.status === 'earned' ? 'gold' : 'plain'}>{c.status}</Badge>{c.payout ? ` payout ${c.payout}` : ''}{!c.signed && c.status === 'earned' ? ' (agreement not signed)' : ''}</td><td className="p-3 whitespace-nowrap">{when(c.at)}</td>
            <td className="p-3">{fin && c.status === 'earned' && <div className="flex flex-wrap gap-2">
              <form action={commissionDecide}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="decision" value="approve" /><input type="hidden" name="back" value="/staff/partners" /><button className={btn2}>Approve</button></form>
              <form action={commissionDecide} className="flex gap-1"><input type="hidden" name="id" value={c.id} /><input type="hidden" name="decision" value="void" /><input type="hidden" name="back" value="/staff/partners" /><input name="reason" required minLength={5} aria-label="Why void it" className={input} /><button className={btn2}>Void</button></form></div>}</td></tr>))}</Table>)}
    </Card>
    <Card title="Partners">
      {d.partners.length === 0 ? <Empty>No partners yet.</Empty> : (
        <Table head={['Partner', 'Kind', 'Link', 'Agreement', 'Referrals', 'Earned', 'Terms', '']}>{d.partners.map((x) => (
          <tr key={x.id} className="border-b border-[var(--line)] align-top"><td className="p-3">{x.name}{x.business ? `, ${x.business}` : ''}<p className="text-xs">{x.email}</p></td><td className="p-3">{words(x.kind)}</td><td className="p-3 font-mono">/r/{x.code}</td>
            <td className="p-3">{x.signed ? 'Signed' : 'Not signed'}</td><td className="p-3">{x.leads}</td><td className="p-3">{dollars(x.earned_cents, true)}</td>
            <td className="p-3">{staff.role === 'admin' ? <form action={partnerUpdate} className="grid gap-1"><input type="hidden" name="id" value={x.id} /><input type="hidden" name="back" value="/staff/partners" />
              <label className="text-xs">Guest %<input name="guest_pct" type="number" inputMode="decimal" min={0} max={50} step="0.5" defaultValue={x.guest_pct} className={input} /></label><label className="text-xs">Owner bonus ($, empty: the setting)<input name="owner_bounty" type="number" inputMode="decimal" min={0} className={input} /></label>
              <label className="text-xs">Status<select name="status" defaultValue={x.status} className={input}><option value="active">Active</option><option value="paused">Paused</option><option value="ended">Ended</option></select></label><button className={btn2}>Save</button></form> : `${x.guest_pct}%, ${x.status}`}</td>
            <td className="p-3">{sales && <form action={partnerNewKey}><input type="hidden" name="id" value={x.id} /><input type="hidden" name="back" value="/staff/partners" /><button className={btn2}>Email a new page link</button></form>}{staff.role === 'admin' && <div className="mt-2"><LookButton partner={x.id} label="View their page" /></div>}</td></tr>))}</Table>)}
    </Card>
  </>);
}
