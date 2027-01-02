import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge, btn, btn2, Card, Empty, Flash, Head, input, Table, when, words } from '@/features/portal/ui';
import { dollars } from '@/lib/money';
import { OwnerFileReview, type StaffOwnerFile } from '@/features/staff/OwnerFileReview';
import { FEE_PLANS, TIERS_HINT } from '@/lib/fee-plan';
import { agreementRemind, agreementSend, ownerUpdate, statementBuild } from '@/server/actions/staff';
import { FeePlans, type FeePlanRow } from '@/features/portal/FeePlans';
import { StaffDataChecks } from '@/features/portal/DataChecks';
import { phoneWords } from '@/lib/phone';
import { PersonHistory } from '@/features/staff/PersonHistory';
import { door, requireStaff } from '@/server/session';
import { day, dayRange } from '@/lib/dates';

type Split = { base_cents: number; fee_pct: number; fee_cents: number; owner_cents: number; damage_cents: number };
type Owner = { customer_id: string; data_checks?: unknown; id: string; name: string; email: string; phone: string | null; company: string | null; status: string; fee_pct: number | null; fee_reason: string | null; notes: string | null; fee_now: number; fee_usual: number; fee_words: string; files: StaffOwnerFile[]; fee_plans: FeePlanRow[]; fee_notice_days: number; created_at: string; lead_id: string | null;
  payout_account: { enabled: boolean; due: string[] } | null;
  listings: Array<{ id: string; title: string; status: string; review: string; slug: string; blockers: string[]; min: number | null; max: number | null; price: number }>;
  agreements: Array<{ id: string; status: string; listing: string | null; fee_pct: number; fee_words: string; sent_at: string; signed_at: string | null; signer: string | null; sha: string }>;
  stays: Array<{ id: string; number: string; listing: string; check_in: string; check_out: string; status: string; own: boolean; split: Split }>;
  notices: Array<{ title: string; at: string; urgent: boolean; read: boolean }> };

export default async function OwnerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const staff = await requireStaff(`/staff/owners/${id}`);
  const [sp, o] = await Promise.all([searchParams, door<Owner | null>(staff, 'staff_read', 'owner', { id })]);
  if (!o) notFound();
  const back = `/staff/owners/${id}`;
  const lastMonth = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 1, 1)).toISOString().slice(0, 10);
  return (<>
    <Head title={o.name} lead={`${o.email}${o.phone ? `, ${phoneWords(o.phone)}` : ''}${o.company ? `, ${o.company}` : ''}. Owner since ${day(o.created_at)}. Fee now ${o.fee_words}.`}><Link href="/staff/owners" className={btn2}>All owners</Link></Head>
    <Flash sp={sp} />
    <StaffDataChecks issues={o.data_checks} who={o.name ?? 'the owner'} subject="owner" subjectId={o.id} back={back} />
    <Card title="Properties">
      {o.listings.length === 0 ? <Empty>No properties yet. The owner adds them in their account.</Empty> : (
        <Table head={['Property', 'Status', 'Price', 'Owner limits', 'Missing']}>{o.listings.map((l) => (
          <tr key={l.id} className="border-b border-[var(--line)]"><td className="p-3"><Link className="underline" href={`/staff/owners/listing/${l.id}`}>{l.title}</Link></td><td className="p-3"><Badge>{l.status === 'live' ? 'live' : words(l.review)}</Badge></td>
            <td className="p-3">{l.price ? dollars(l.price) : 'not set'}</td><td className="p-3">{l.min === null && l.max === null ? 'None' : <>{l.min !== null ? dollars(l.min) : 'none'} to {l.max !== null ? dollars(l.max) : 'none'}</>}</td><td className="p-3 text-sm">{l.blockers.join('; ')}</td></tr>))}</Table>)}
    </Card>
    <Card title="Agreements">
      {o.agreements.some((a) => a.status === 'sent') && <div className="mb-3 flex flex-wrap items-center gap-2 text-sm" data-testid="agreements-waiting"><p><strong>Waiting for the owner&apos;s signature.</strong> No property of theirs goes live until it is signed.</p>
        {['sales', 'guest_support', 'admin'].includes(staff.role) && <form action={agreementRemind}><input type="hidden" name="owner_id" value={o.id} /><input type="hidden" name="back" value={back} /><button className={btn2}>Send reminder</button></form>}</div>}
      {o.agreements.length > 0 && <ul className="grid gap-1 mb-3 text-sm">{o.agreements.map((a) => <li key={a.id}><Badge tone={a.status === 'signed' ? 'dark' : a.status === 'sent' ? 'gold' : 'plain'}>{a.status}</Badge> {a.listing ?? 'All properties'}, {a.fee_words}, sent {when(a.sent_at)}{a.signed_at ? `, signed ${when(a.signed_at)} by ${a.signer}` : ''} (fingerprint {a.sha})</li>)}</ul>}
      {(staff.role === 'sales' || staff.role === 'admin') && <form action={agreementSend} className="grid sm:grid-cols-3 lg:grid-cols-4 gap-2 items-end"><input type="hidden" name="owner_id" value={o.id} /><input type="hidden" name="back" value={back} />
        <label className="text-sm">For<select name="listing_id" className={input}><option value="">All their properties</option>{o.listings.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}</select></label>
        <label className="text-sm">Fee % (empty: {o.fee_usual}%)<input name="fee_pct" type="number" inputMode="decimal" min={0} max={100} step="0.5" className={input} /></label>
        <label className="text-sm">Reason (above the table, or own terms)<input name="reason" className={input} /></label><button className={btn}>Send the management agreement</button>
        <details className="col-span-full text-sm"><summary className="underline cursor-pointer min-h-10 inline-flex items-center">Own terms: steps by number of places, or a flat amount a month</summary><div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 items-end mt-1">
          <label>How the fee works<select name="plan" className={input}>{FEE_PLANS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label>Steps: places, then percent<input name="tiers" maxLength={200} placeholder={TIERS_HINT} className={input} /></label>
          <label>Flat amount a month for each place ($)<input name="monthly" type="number" inputMode="decimal" min={1} step="0.01" className={input} /></label>
          <label>Starts with the month of (empty: this month)<input name="starts" type="date" className={input} /></label></div>
          <p className="text-xs mt-2">A flat amount leaves the percent at 0 unless you type one. Own terms start after the owner signs, and a statement that was sent never changes.</p></details></form>}
    </Card>
    <section id="files" className="scroll-mt-28"><Card title="Files from the owner" warn={o.files.some((x) => x.status === 'waiting')}>
      <OwnerFileReview files={o.files} back={back} role={staff.role} /></Card></section>
    <Card title="Stays">
      {o.stays.length === 0 ? <Empty>No stays yet.</Empty> : (
        <Table head={['Stay', 'Place', 'Dates', 'Status', 'Revenue', 'Fee', 'Owner']}>{o.stays.map((k) => (
          <tr key={k.id} className="border-b border-[var(--line)]"><td className="p-3"><Link className="underline" href={`/staff/requests/${k.id}`}>{k.number}</Link>{k.own ? ' (own)' : ''}</td><td className="p-3">{k.listing}</td><td className="p-3 whitespace-nowrap">{dayRange(k.check_in, k.check_out)}</td>
            <td className="p-3">{words(k.status)}</td><td className="p-3">{dollars(k.split.base_cents, true)}</td><td className="p-3">{dollars(k.split.fee_cents, true)}</td><td className="p-3">{dollars(k.split.owner_cents, true)}</td></tr>))}</Table>)}
      {(staff.role === 'finance' || staff.role === 'admin') && <form action={statementBuild} className="flex flex-wrap gap-2 items-end mt-3"><input type="hidden" name="owner_id" value={o.id} /><input type="hidden" name="back" value={back} />
        <label className="text-sm">Month<input name="period" type="date" defaultValue={lastMonth} className={input} /></label><button className={btn2}>Build the statement draft</button></form>}
    </Card>
    <Card title="Payouts"><p className="text-sm">{o.payout_account?.enabled ? 'Payout account ready.' : o.payout_account ? `Payout account started, ${o.payout_account.due.length} detail(s) still needed.` : 'No payout account yet: Finance pays by bank transfer and records it on Payouts.'}</p></Card>
    {staff.role === 'admin' && <Card title="Terms and notes (Admin)">
      <form action={ownerUpdate} className="grid sm:grid-cols-2 gap-2"><input type="hidden" name="id" value={o.id} /><input type="hidden" name="back" value={back} />
        <label className="text-sm">Fee % for this owner (empty: the table)<input name="fee_pct" type="number" inputMode="decimal" min={0} max={100} step="0.5" defaultValue={o.fee_pct ?? ''} className={input} /></label>
        <label className="text-sm">Why it differs<input name="fee_reason" defaultValue={o.fee_reason ?? ''} className={input} /></label>
        <label className="text-sm">Status<select name="status" defaultValue={o.status} className={input}><option value="active">Active</option><option value="paused">Paused</option><option value="ended">Ended</option></select></label>
        <label className="text-sm">Company<input name="company" defaultValue={o.company ?? ''} className={input} /></label>
        <label className="text-sm sm:col-span-2">Staff notes (the owner never sees them)<textarea name="notes" rows={3} defaultValue={o.notes ?? ''} className={input} /></label>
        <div><button className={btn}>Save</button></div></form>
      <p className="text-xs mt-2">A fee change applies to stays from now on through new agreements; a signed agreement&apos;s fee is kept for its property.</p>
      <h3 className="font-semibold text-sm mt-4 mb-2">Change the fee on a later day</h3><FeePlans owner={o.id} plans={o.fee_plans} notice={o.fee_notice_days} back={back} />
    </Card>}
    <PersonHistory customer={o.customer_id} staff={staff} />
    <Card title="What the owner was told">{o.notices.length === 0 ? <Empty>Nothing yet.</Empty> : <ul className="text-sm grid gap-1">{o.notices.map((n, i) => <li key={i}>{when(n.at)}: {n.title}{n.urgent ? ' (texted)' : ''}{n.read ? '' : ', unread'}</li>)}</ul>}</Card>
  </>);
}
