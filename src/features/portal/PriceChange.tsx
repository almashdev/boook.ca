import { day } from '@/lib/dates';
import { dollars } from '@/lib/money';
import { changeable, type PriceLine } from '@/lib/price-lines';
import { priceChange, priceTell } from '@/server/actions/staff';
import { Badge, btn2, Card, input, when } from './ui';

// Change one thing on an open offer or a signed stay (REQ-112). Every other line keeps its price; the database sends the
// next version of an open offer, or leaves a balance or a credit on a signed stay. Off: nothing is emailed until staff say so.
export interface PriceChanged { id: string; what: string; old_total_cents: number; new_total_cents: number; at: string; told: boolean; by: string | null }

const Tell = () => (<>
  <label className="text-sm">Message to the guest (optional, goes in the email)<textarea name="message" rows={2} maxLength={1000} className={input} /></label>
  <label className="text-sm flex items-center gap-2 min-h-11"><input type="checkbox" name="tell" defaultChecked /> Tell the guest by email</label></>);
export function PriceChange({ id, back, may, status, checkIn, checkOut, lines, changes }: { id: string; back: string; may: boolean; status: string; checkIn: string; checkOut: string; lines: PriceLine[]; changes: PriceChanged[] }) {
  const signed = !['requested', 'needs_info', 'offered'].includes(status), open = changeable(lines), quiet = changes.some((c) => !c.told);
  if (!may && !changes.length) return null;
  const hidden = (op: string | null) => <><input type="hidden" name="id" value={id} /><input type="hidden" name="back" value={back} />{op && <input type="hidden" name="op" value={op} />}</>;
  const box = 'border border-[var(--line)] p-3', head = 'font-semibold text-sm cursor-pointer min-h-11 flex items-center';
  return (<div id="price"><Card title={lines.length ? 'Change the price or the dates' : 'Change the dates'} warn={quiet}>
    {changes.length > 0 && <ul className="divide-y divide-[var(--line)] text-sm mb-3">{changes.map((c) => <li key={c.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
      <span>{c.what}: {dollars(c.old_total_cents, true)} to <strong>{dollars(c.new_total_cents, true)}</strong>, {when(c.at)}{c.by ? `, ${c.by}` : ''}</span><Badge tone={c.told ? 'plain' : 'warn'}>{c.told ? 'Emailed' : 'Not emailed'}</Badge></li>)}</ul>}
    {may && quiet && <form action={priceTell} className="mb-4"><input type="hidden" name="id" value={id} /><input type="hidden" name="back" value={back} /><button className={btn2}>Email the guest the new price</button></form>}
    {may && <div className="grid lg:grid-cols-3 gap-3 items-start">
      {lines.length > 0 && <details className={box} data-guide="price-line"><summary className={head}>Change one line</summary>
        <form action={priceChange} className="grid gap-2 mt-2">{hidden(null)}
          <label className="text-sm">Line<select name="line" className={input}>{open.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></label>
          <label className="text-sm">Do this<select name="op" className={input}><option value="amount">Give it the new amount</option><option value="remove">Take it off</option></select></label>
          <label className="text-sm">New amount ($, before taxes)<input name="amount" type="number" inputMode="decimal" min="0" step="0.01" className={input} /></label>
          <Tell /><div><button className={btn2}>Save the line</button></div></form></details>}
      {lines.length > 0 && <details className={box} data-guide="price-add"><summary className={head}>Add a charge or a discount</summary>
        <form action={priceChange} className="grid gap-2 mt-2">{hidden('add')}
          <label className="text-sm">What it is for (the guest reads it)<input name="label" required maxLength={80} className={input} /></label>
          <label className="text-sm">Amount ($, before taxes)<input name="amount" type="number" inputMode="decimal" min="0.01" step="0.01" required className={input} /></label>
          <label className="text-sm">It is<select name="less" className={input}><option value="false">A charge, on top</option><option value="true">A discount, off the price</option></select></label>
          <Tell /><div><button className={btn2}>Add it</button></div></form></details>}
      {status !== 'checked_out' && <details className={box} data-guide="price-dates"><summary className={head}>Change the dates</summary>
        <form action={priceChange} className="grid gap-2 mt-2">{hidden('dates')}
          {signed ? <p className="text-sm">Check-in stays {day(checkIn)}. More nights are priced on their own; nights taken off give back what they cost.</p>
            : <label className="text-sm">Check-in<input name="check_in" type="date" defaultValue={checkIn} required className={input} /></label>}
          <label className="text-sm">Check-out<input name="check_out" type="date" defaultValue={checkOut} required className={input} /></label>
          {lines.length > 0 ? <Tell /> : null}<div><button className={btn2}>Save the dates</button></div></form></details>}
    </div>}
    <p className="text-xs text-[var(--text-2)] mt-3">{signed ? 'Dearer: the guest gets a balance with a Pay button. Cheaper: the difference waits as one refund for Finance. ' : status === 'offered' ? 'The open offer is replaced by its next version, so the guest always sees one amount. ' : ''}No other line changes its price.</p>
  </Card></div>);
}
