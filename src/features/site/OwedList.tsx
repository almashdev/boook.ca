import { day } from '@/lib/dates';
import { dollars } from '@/lib/money';
import { owedTotal, type OwedRow } from '@/lib/owed';
import { owedPay } from '@/server/actions/guest';

// Still to pay: every open amount with its own Pay button, and the total when there are two or more.
export function OwedList({ rows, back }: { rows: OwedRow[]; back: string }) {
  if (!rows.length) return null;
  return (<section id="owed" className="bg-white border-2 border-[#C9A84C] p-5 mb-6 scroll-mt-28" aria-labelledby="owed-h" data-testid="owed">
    <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 id="owed-h" className="text-xl font-bold">Still to pay</h2>{rows.length > 1 && <p className="font-bold">Total {dollars(owedTotal(rows), true)}</p>}</div>
    <ul className="divide-y divide-gray-100">{rows.map((r) => <li key={r.key} className="py-3 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 flex-1 basis-60"><p className="font-semibold">{r.title}: {dollars(r.cents, true)}</p><p className="text-sm text-gray-600">{r.note}</p>
        {r.dueOn && <p className={`text-sm font-medium ${r.overdue ? 'text-red-700' : ''}`}>{r.overdue ? `Overdue since ${day(r.dueOn)}` : `Due ${day(r.dueOn)}`}</p>}
        {r.how && <p className="text-sm mt-1">{r.how}</p>}</div>
      {!r.how && <form action={owedPay}><input type="hidden" name="key" value={r.key} /><input type="hidden" name="back" value={back} />
        <button className="px-6 py-3 min-h-11 bg-[#C9A84C] text-[#0A0A0A] font-bold">Pay {dollars(r.cents, true)}</button></form>}
    </li>)}</ul></section>);
}
