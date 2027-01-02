import { Badge, btn, btn2, Card, Empty, Flash, Head, input, Rows, when, words } from '@/features/portal/ui';
import { dollars } from '@/lib/money';
import { day } from '@/lib/dates';
import { remindNote } from '@/lib/invoice';
import { giftResend, invoicePay, invoiceRefund, invoiceSave, invoiceSend, invoiceVoid } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';

interface Inv { id: string; number: string; kind: 'invoice' | 'gift_card'; to_name: string; company: string | null; email: string; lines: Array<{ label: string; amount_cents: number }>; tax_bps: number; tax_cents: number; total_cents: number; due_on: string; note: string | null; status: 'draft' | 'sent' | 'paid' | 'void';
  token: string; said_at: string | null; sent_at: string | null; created_at: string; paid_cents: number; open_cents: number; late: boolean; by: string | null; payments: Array<{ kind: string; method: string; amount_cents: number; note: string | null; at: string; by: string | null }>;
  gift: { last4: string; amount_cents: number; balance_cents: number; status: string; to_name: string | null; to_email: string | null; send_on: string | null } | null }
interface Data { rows: Inv[]; open_cents: number; gift_cents: number; gift_on: boolean; reminders_on: boolean; would_remind: number; partners: Array<{ id: string; name: string }> }
const BACK = '/staff/invoices';
const Hidden = ({ id }: { id: string }) => <><input type="hidden" name="id" value={id} /><input type="hidden" name="back" value={BACK} /></>;

/** One form for a new invoice and for a draft. */
function Write({ v, partners }: { v?: Inv; partners: Data['partners'] }) {
  return (<form action={invoiceSave} className="grid sm:grid-cols-2 gap-2 items-end text-sm"><Hidden id={v?.id ?? ''} />
    {!v && partners.length > 0 && <label className="sm:col-span-2">A partner (empty: type who it is for)<select name="partner_id" defaultValue="" className={input}><option value="">Somebody else</option>{partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
    <label>Name<input name="to_name" maxLength={120} defaultValue={v?.to_name} className={input} /></label>
    <label>Company (optional)<input name="company" maxLength={120} defaultValue={v?.company ?? ''} className={input} /></label>
    <label>Email it goes to<input name="email" type="email" maxLength={200} defaultValue={v?.email} className={input} /></label>
    <label>Due on (empty: in 14 days)<input name="due_on" type="date" defaultValue={v?.due_on} className={input} /></label>
    {[1, 2, 3, 4, 5].map((i) => { const l = v?.lines[i - 1]; return (<div key={i} className="sm:col-span-2 grid grid-cols-[1fr_8rem] gap-2"><label>{i === 1 ? 'What it is for' : `Line ${i} (optional)`}<input name={`item${i}`} maxLength={200} required={i === 1} defaultValue={l?.label} className={input} /></label>
      <label>Amount ($)<input name={`amount${i}`} type="number" inputMode="decimal" min="0.01" step="0.01" required={i === 1} defaultValue={l ? (l.amount_cents / 100).toFixed(2) : undefined} className={input} /></label></div>); })}
    <label>Tax (%)<input name="tax_pct" type="number" inputMode="decimal" min={0} max={30} step="0.01" defaultValue={v ? v.tax_bps / 100 : 13} className={input} /></label>
    <label>A word to them (optional)<input name="note" maxLength={500} defaultValue={v?.note ?? ''} className={input} /></label>
    <div className="sm:col-span-2"><button className={btn2}>{v ? 'Save the changes' : 'Save as a draft'}</button></div></form>);
}

// Invoices to any person or company, and the gift cards sold on the site (0280). Finance and Admin. Money is written down here by a person.
export default async function Invoices({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireStaff(BACK);
  const [sp, d] = await Promise.all([searchParams, door<Data>(staff, 'staff_read', 'invoices')]);
  return (<>
    <Head title="Invoices" lead="Bill any person or company, partners too. They get a page that shows how to pay. Gift cards sold on the site are here too." />
    <Flash sp={sp} />
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-5">{([['Open on invoices', d.open_cents], ['On gift cards, not used yet', d.gift_cents]] as Array<[string, number]>).map(([k, c]) => (
      <div key={k} className="bg-[var(--bg)] border border-[var(--line)] p-4"><p className="text-sm text-[var(--text-2)]">{k}</p><p className="text-2xl font-bold">{dollars(c, true)}</p></div>))}</div>
    <p className="text-sm text-[var(--text-2)] mb-4" data-testid="invoice-reminders">{remindNote(d)}</p>
    <Card title="Write an invoice"><Write partners={d.partners} /></Card>
    <Card>{d.rows.length === 0 ? <Empty>No invoices yet.</Empty> : (
      <Rows id="invoices" className="grid gap-4" data-testid="invoices">{d.rows.map((v) => (
        <li key={v.id} className="grid gap-2 border-b border-[var(--line)] pb-4 text-sm min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold min-w-0 break-words">{v.number}, {v.company ? `${v.to_name}, ${v.company}` : v.to_name}</p><span className="flex flex-wrap items-center gap-2"><strong>{dollars(v.total_cents, true)}</strong>
            <Badge tone={v.status === 'paid' ? 'dark' : v.late ? 'warn' : v.status === 'sent' ? 'gold' : 'plain'}>{v.late ? 'Late' : v.status === 'sent' ? 'Waits for payment' : v.status}</Badge>{v.said_at && <Badge tone="gold">They say it is sent</Badge>}</span></div>
          <p className="text-[var(--text-2)] break-words">{v.email}. {v.status === 'draft' ? 'Not sent yet' : `Due ${day(v.due_on)}`}. {v.lines.map((l) => `${l.label} ${dollars(l.amount_cents, true)}`).join(', ')}{v.tax_cents > 0 ? `, tax ${dollars(v.tax_cents, true)}` : ''}.{v.by ? ` Written by ${v.by}.` : ''}</p>
          {v.gift && <p>Gift card ending {v.gift.last4}: {v.gift.status === 'active' ? `${dollars(v.gift.balance_cents, true)} of ${dollars(v.gift.amount_cents, true)} left` : v.gift.status === 'waiting' ? 'starts when the money is recorded' : 'never started'}{v.gift.to_name ? `, for ${v.gift.to_name}` : ''}{v.gift.send_on ? `, sent on ${day(v.gift.send_on)}` : ''}.</p>}
          {v.payments.length > 0 && <ul className="text-[var(--text-2)]">{v.payments.map((p, i) => <li key={i}>{p.kind === 'refund' ? 'Sent back' : 'Received'} {dollars(p.amount_cents, true)}, {words(p.method)}, {when(p.at)}{p.by ? `, ${p.by}` : ''}{p.note ? `: ${p.note}` : ''}</li>)}</ul>}
          <div className="flex flex-wrap gap-x-5 gap-y-2 items-start">
            {(v.status === 'draft' || v.status === 'sent') && <form action={invoiceSend}><Hidden id={v.id} /><button className={v.status === 'draft' ? btn : btn2}>{v.status === 'draft' ? 'Send it' : 'Send it again'}</button></form>}
            {v.status !== 'draft' && <a href={`/invoice/${v.token}`} target="_blank" rel="noopener" className="underline py-2">The page they see</a>}
            {v.gift?.status === 'active' && <form action={giftResend}><Hidden id={v.id} /><button className={btn2}>Send the code again</button></form>}
            {(v.status === 'draft' || (v.status === 'sent' && v.paid_cents === 0)) && <form action={invoiceVoid}><Hidden id={v.id} /><button className={btn2}>Void it</button></form>}
          </div>
          {v.status === 'draft' && <details><summary className="underline cursor-pointer">Change it</summary><div className="mt-2"><Write v={v} partners={[]} /></div></details>}
          {v.open_cents > 0 && <details open={!!v.said_at}><summary className="underline cursor-pointer">Record money received</summary><form action={invoicePay} className="grid sm:grid-cols-3 gap-2 items-end mt-2"><Hidden id={v.id} />
            <label>Amount ({dollars(v.open_cents, true)} is open)<input name="amount" type="number" inputMode="decimal" min="0.01" step="0.01" required className={input} /></label>
            <label>How<select name="method" className={input}><option value="etransfer">E-transfer</option><option value="cash">Cash</option><option value="other">Other</option></select></label>
            <label>Note<input name="note" maxLength={500} className={input} /></label><div><button className={btn}>Record payment</button></div></form></details>}
          {v.paid_cents > 0 && <details><summary className="underline cursor-pointer">Write down money you sent back</summary><form action={invoiceRefund} className="grid sm:grid-cols-3 gap-2 items-end mt-2"><Hidden id={v.id} />
            <label>Amount (up to {dollars(v.gift ? Math.min(v.gift.balance_cents, v.paid_cents) : v.paid_cents, true)})<input name="amount" type="number" inputMode="decimal" min="0.01" step="0.01" required className={input} /></label>
            <label>How<select name="method" className={input}><option value="etransfer">E-transfer</option><option value="cash">Cash</option><option value="other">Other</option></select></label>
            <label>Why<input name="note" required minLength={5} maxLength={300} className={input} /></label>
            <label className="sm:col-span-3 flex items-center gap-2"><input name="mistake" type="checkbox" className="h-5 w-5 shrink-0" />It was recorded by mistake: no money moved and nobody gets an email</label><div><button className={btn2}>Write it down</button></div></form>
            <p className="text-xs text-[var(--text-2)] mt-1">This sends no money. Send it from the bank first.</p></details>}
        </li>))}</Rows>)}</Card>
  </>);
}
