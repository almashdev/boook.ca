import Image from 'next/image';
import { Badge, btn, btn2, Card, input, when, words } from '@/features/portal/ui';
import { dollars } from '@/lib/money';
import { chargeAdd, chargeDecide, chargeNote } from '@/server/actions/staff';
import { door, type Staff } from '@/server/session';
import { EVIDENCE, isPhoto, UNIT, type Charge, type ChargeType } from './types';

// Charges after a stay for staff: each one with its number, evidence (automatic and added), what is still missing, the
// guest's answer, the dispute kit, and Finance's decision. Operations, Guest support and Finance propose; Finance decides.
export async function StaffCharges({ staff, bookingId, status, role, back }: { staff: Staff; bookingId: string; status: string; role: string; back: string }) {
  const d = await door<{ charges: Charge[]; types: ChargeType[]; hold: { amount_cents: number; status: string } | null }>(staff, 'staff_read', 'charges', { id: bookingId });
  const open = ['checked_in', 'checked_out', 'completed'].includes(status);
  if (!d.charges.length && !open) return null;
  const finance = role === 'finance' || role === 'admin';
  const held = d.hold?.status === 'held' ? d.hold.amount_cents : 0;
  return (
    <Card title="Charges after the stay" warn={d.charges.some((c) => c.status === 'proposed')}>
      <div id="charges" />
      {d.charges.length === 0 && <p className="text-sm text-[var(--text-2)] mb-3">No charges on this stay.</p>}
      <ul className="divide-y divide-[var(--line)] text-sm mb-3">{d.charges.map((c) => <li key={c.id} className="py-3">
        <div className="flex flex-wrap justify-between gap-2"><span className="min-w-0 break-words"><strong>{c.number} {c.kind_label}</strong>: {c.reason} <Badge tone={c.status === 'proposed' ? 'gold' : c.status === 'captured' ? 'dark' : 'plain'}>{c.status === 'captured' ? 'charged' : words(c.status)}</Badge></span>
          <span>{c.amount_cents ? dollars(c.amount_cents, true) : 'amount to set'}{c.units > 1 ? ` (${c.units} ${UNIT[c.unit]})` : ''}</span></div>
        <p className="text-xs text-[var(--text-2)] mt-1">{c.status === 'proposed' ? (c.answered_at ? `The guest answered ${when(c.answered_at)}: ${c.guest_agrees ? 'they agree' : 'they do not agree'}.` : `The guest can answer until ${when(c.answer_by)}.`) : `Decided ${when(c.decided_at)}${c.collected_cents ? `, ${dollars(c.collected_cents, true)} from the hold` : ''}${c.claim_id ? ', the rest as a claim' : ''}.`}</p>
        {c.guest_answer && <blockquote className="mt-1 border-l-4 border-[var(--line)] pl-3 whitespace-pre-line break-words">{c.guest_answer}</blockquote>}
        <details className="mt-2"><summary className="cursor-pointer underline">Evidence ({c.evidence.length}){c.missing.length > 0 ? `, missing: ${c.missing.map((m) => EVIDENCE[m] ?? m).join(', ')}` : ''}</summary>
          <ul className="grid grid-cols-3 sm:grid-cols-6 gap-2 mt-2">{c.evidence.filter(isPhoto).map((e) => <li key={e.id}><a href={`/api/evidence/${e.id}`} target="_blank" rel="noopener"><Image unoptimized width={200} height={200} src={`/api/evidence/${e.id}`} alt={e.label} loading="lazy" className="aspect-square w-full object-cover border border-[var(--line)]" /></a><span className="text-xs block break-words">{e.label}</span></li>)}</ul>
          <ul className="mt-2 list-disc pl-5">{c.evidence.filter((e) => !isPhoto(e)).map((e) => <li key={e.id} className="break-words">{EVIDENCE[e.kind] ?? e.kind}: {e.label}{e.key ? <> (<a className="underline" href={`/api/evidence/${e.id}`}>open</a>)</> : ''}{e.kind === 'checklist' && Array.isArray(e.detail.lines) ? `: ${(e.detail.lines as Array<{ item: string; problem?: boolean; note?: string }>).filter((l) => l.problem).map((l) => `${l.item} (${l.note ?? 'problem'})`).join('; ') || 'no problem lines'}` : ''}</li>)}</ul>
        </details>
        <div className="flex flex-wrap gap-3 mt-2 items-end">
          <a className={btn2} href={`/staff/requests/${bookingId}/charges/${c.id}/kit`}>Dispute kit (PDF)</a>
          {c.status === 'proposed' && <form action="/api/staff/charge-evidence" method="post" encType="multipart/form-data" className="flex flex-wrap gap-2 items-end"><input type="hidden" name="charge_id" value={c.id} /><input type="hidden" name="back" value={back} />
            <label className="text-sm">Add a photo or PDF<input name="file" type="file" accept="image/jpeg,image/png,application/pdf" required className="block" /></label>
            <label className="text-sm">What it shows<input name="label" maxLength={200} className={input} /></label><button className={btn2}>Add evidence</button></form>}
          {c.status === 'proposed' && <form action={chargeNote} className="flex flex-wrap gap-2 items-end"><input type="hidden" name="charge_id" value={c.id} /><input type="hidden" name="back" value={back} />
            <label className="text-sm">Or a note<input name="label" minLength={10} maxLength={200} className={input} /></label><button className={btn2}>Add the note</button></form>}
        </div>
        {c.status === 'proposed' && finance && <div className="flex flex-wrap gap-3 mt-3 items-end">
          <form action={chargeDecide} className="flex flex-wrap gap-2 items-end"><input type="hidden" name="charge_id" value={c.id} /><input type="hidden" name="back" value={back} /><input type="hidden" name="decision" value="capture" />
            <label className="text-sm">Amount{held ? ` (the hold of ${dollars(held, true)} pays first, the rest becomes a claim)` : ' (no open hold: all of it becomes a claim)'}<input name="amount" type="number" inputMode="decimal" min="0.01" step="0.01" defaultValue={c.amount_cents ? (c.amount_cents / 100).toFixed(2) : ''} required className={input} /></label>
            <button className={btn} disabled={c.missing.length > 0} title={c.missing.length > 0 ? 'Add the missing evidence first.' : undefined}>Take the charge</button></form>
          <form action={chargeDecide} className="flex gap-2 items-end"><input type="hidden" name="charge_id" value={c.id} /><input type="hidden" name="back" value={back} /><input type="hidden" name="decision" value="waive" />
            <label className="text-sm">Note<input name="note" maxLength={500} className={input} /></label><button className={btn2}>Drop it</button></form></div>}
      </li>)}</ul>
      {open && role !== 'sales' && <form action={chargeAdd} className="grid md:grid-cols-4 gap-2 items-end"><input type="hidden" name="id" value={bookingId} /><input type="hidden" name="back" value={back} />
        <label className="text-sm">For<select name="kind" className={input}>{d.types.map((t) => <option key={t.code} value={t.code}>{t.label}{t.cents ? `, ${dollars(t.cents, true)} ${UNIT[t.unit]}` : ''}</option>)}</select></label>
        <label className="text-sm">Hours or extra guest nights<input name="units" type="number" inputMode="numeric" min="1" max="500" step="1" className={input} /></label>
        <label className="text-sm">Amount (empty: the standard one)<input name="amount" type="number" inputMode="decimal" min="0.01" step="0.01" className={input} /></label>
        <label className="text-sm">Reason (the guest reads it)<input name="reason" required minLength={3} maxLength={500} className={input} /></label>
        <div className="md:col-span-4"><button className={btn2}>Propose a charge</button></div></form>}
      <p className="text-xs text-[var(--text-2)] mt-2">The guest is told at once, with the evidence, and can answer. Finance decides after the answer or the answer days. Evidence the type needs must be in first. The deposit hold is let go by itself once nothing is open.</p>
    </Card>
  );
}
