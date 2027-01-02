import Link from 'next/link';
import { dayRange } from '@/lib/dates';
import { waitingWords } from '@/lib/pay-plan';
import { torontoDay } from '@/lib/toronto-day';
import { PrintButton } from './PrintButton';
import { day, money, month } from './ui';

export interface Statement { id: string; owner: string; company: string | null; period: string; status: string; lines: Array<{ number: string; listing: string; check_in: string; check_out: string; nights: number; status: string; base_cents: number; fee_pct: number; fee_cents: number; damage_cents: number; owner_cents: number }>;
  expenses: Array<{ spent_on: string; listing: string; category: string; note: string; amount_cents: number }>; stays_cents: number; fee_cents: number; damage_cents: number; expense_cents: number; carried_cents: number; net_cents: number;
  /** flat amounts of the month, part of fee_cents; an answer kept from before has none */ monthly?: Array<{ listing_id: string; listing: string; amount_cents: number }>; /** stays that wait for the guest's last part (0288) */ waiting?: string[]; first_period: boolean; first_signed: string | null; note: string | null; sent_at: string | null; built_at: string; approved_by?: string | null;
  payout: { status: string; amount_cents: number; sent_at: string | null; eligible_at: string; manual: boolean } | null }

/** The owner statement, the same for the owner and for Finance; every total is from the database and ties to the cent. */
export function StatementView({ s, back }: { s: Statement; back: string }) {
  const partial = s.first_period && s.first_signed && s.first_signed.slice(0, 7) === s.period.slice(0, 7);
  return (
    <article className="bg-white border border-gray-200 p-6 print:border-0">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-6 print:hidden"><Link href={back} className="underline text-sm">Back</Link><span className="flex gap-2">{back.startsWith('/owner') && <a href={`/owner/statements/${s.id}/pdf`} className="inline-flex items-center justify-center text-center px-4 py-2 border border-[#0A0A0A] bg-white text-sm font-medium">Download PDF</a>}<PrintButton /></span></div>
      <header className="flex flex-wrap justify-between gap-4 border-b border-gray-200 pb-4 mb-4">
        <div><p className="font-bold tracking-[0.3em]">BOO<span className="text-[#C9A84C]">O</span>K</p><p className="text-sm text-gray-600">Owner statement</p></div>
        <div className="text-sm text-right"><p className="font-semibold">{s.owner}{s.company ? `, ${s.company}` : ''}</p><p>{month(s.period)}</p>{s.sent_at && <p>Sent {torontoDay(s.sent_at)}</p>}</div>
      </header>
      <h1 className="text-2xl font-bold mb-2">Statement for {month(s.period)}</h1>
      {s.status !== 'sent' && <p className="mb-3 text-sm font-semibold">Draft: not sent to the owner yet.</p>}
      {s.first_period && <p className="text-sm text-gray-700 mb-3">Your first statement{partial ? `: it covers the stays from ${day(s.first_signed)}, the day the agreement was signed, to the end of the month` : ''}.</p>}
      <h2 className="font-semibold mt-4 mb-2">Stays on this statement</h2>
      {s.lines.length === 0 ? <p className="text-sm text-gray-600">None.</p> : (
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left border-b border-gray-200">{['Stay', 'Place', 'Dates', 'Nights', 'Stay revenue', 'Fee', 'Damage paid', 'Your share'].map((h) => <th key={h} scope="col" className="p-2 whitespace-nowrap">{h}</th>)}</tr></thead>
          <tbody>{s.lines.map((l) => <tr key={l.number} className="border-b border-gray-100"><td className="p-2 whitespace-nowrap">{l.number}{l.status === 'cancelled' ? ' (cancelled)' : ''}</td><td className="p-2">{l.listing}</td><td className="p-2 whitespace-nowrap">{dayRange(l.check_in, l.check_out)}</td><td className="p-2">{l.nights}</td>
            <td className="p-2">{money(l.base_cents)}</td><td className="p-2">-{money(l.fee_cents)} ({l.fee_pct}%)</td><td className="p-2">{money(l.damage_cents)}</td><td className="p-2 font-semibold">{money(l.owner_cents + l.damage_cents)}</td></tr>)}</tbody></table></div>)}
      {waitingWords(s.waiting) && <p className="text-sm text-gray-700 mt-2" data-testid="statement-waiting">{waitingWords(s.waiting)}</p>}
      {!!s.monthly?.length && <><h2 className="font-semibold mt-6 mb-2">Flat amount for the month</h2>
        <ul className="text-sm grid gap-1">{s.monthly.map((m) => <li key={m.listing_id} className="flex justify-between gap-3 border-b border-gray-100 pb-1"><span>{m.listing}</span><span>-{money(m.amount_cents)}</span></li>)}</ul><p className="text-xs text-gray-600 mt-1">It is part of the management fee below.</p></>}
      <h2 className="font-semibold mt-6 mb-2">Expenses charged to you</h2>
      {s.expenses.length === 0 ? <p className="text-sm text-gray-600">None.</p> : (
        <ul className="text-sm grid gap-1">{s.expenses.map((e, i) => <li key={i} className="flex justify-between gap-3 border-b border-gray-100 pb-1"><span>{day(e.spent_on)}, {e.listing}: {e.note}</span><span>-{money(e.amount_cents)}</span></li>)}</ul>)}
      <table className="w-full text-sm mt-6 max-w-md ml-auto"><tbody>
        {([['Stay revenue for you', s.stays_cents], ['Management fee', -s.fee_cents], ['Damage paid by guests', s.damage_cents], ['Expenses', -s.expense_cents], ...(s.carried_cents ? [['Balance from an earlier statement', s.carried_cents] as [string, number]] : [])] as Array<[string, number]>).map(([k, v]) => (
          <tr key={k} className="border-b border-gray-100"><th scope="row" className="p-2 text-left font-normal">{k}</th><td className="p-2 text-right">{money(v)}</td></tr>))}
        <tr><th scope="row" className="p-2 text-left">{s.net_cents < 0 ? 'Carried to your next statement' : 'Amount for you'}</th><td className="p-2 text-right font-bold text-lg">{money(s.net_cents)}</td></tr>
      </tbody></table>
      {s.payout && <p className="text-sm mt-4">Payout: {s.payout.status === 'sent' ? `sent ${torontoDay(s.payout.sent_at)}${s.payout.manual ? ' by bank transfer' : ''}` : `due from ${torontoDay(s.payout.eligible_at)}`}.</p>}
      {s.note && <p className="text-sm mt-4 border-l-4 border-[#C9A84C] pl-3">{s.note}</p>}
      <p className="text-xs text-gray-600 mt-6">Taxes guests pay go to the government and are not revenue. The cleaning fee and the damage deposit are handled as your agreement says. Questions about this statement: reply to the statement email.</p>
    </article>
  );
}
