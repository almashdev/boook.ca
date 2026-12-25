import { depositClear, depositRelease } from '@/server/actions/staff';
import { Badge, btn2, input, when } from './ui';

// What a deposit hold waits for (app.deposit_blockers). A row with a source is words or damage somebody has to read:
// Finance or Operations says it is not damage to charge, with the reason. The rest is sorted out where it is.
export type Blocker = { kind: string; label: string; text?: string; at?: string; source?: string };

export const HoldLabels = ({ rows }: { rows: Blocker[] }) => (rows.length === 0 ? <>Nothing</> : (
  <ul className="grid gap-1">{rows.slice(0, 3).map((b, i) => <li key={b.source ?? i}><span className="font-medium">{b.label}</span>{b.text && <span className="block text-xs text-[var(--text-2)] line-clamp-2">{b.text}</span>}</li>)}{rows.length > 3 && <li className="text-xs">and {rows.length - 3} more</li>}</ul>));

export function HoldWaits({ rows, stay, payment, back, role }: { rows: Blocker[]; stay: string; payment: string; back: string; role: string }) {
  const may = ['finance', 'operations', 'admin'].includes(role);
  if (!rows.length) return <p className="text-sm">Nothing keeps this hold. It goes back by itself a day after the turnover is done, or Finance releases it.</p>;
  return (<>
    <p className="text-sm mb-2">This hold does not go back while one of these is open.</p>
    <ul className="divide-y divide-gray-100">{rows.map((b, i) => <li key={b.source ?? i} className="py-3 text-sm grid gap-2">
      <p><Badge tone="warn">{b.label}</Badge>{b.at && b.kind !== 'turnover' ? <span className="text-[var(--text-2)]"> {when(b.at)}</span> : null}</p>
      {b.text && <p className="whitespace-pre-line break-words">{b.text}</p>}
      {b.source && may && <form action={depositClear} className="flex flex-wrap gap-2 items-end"><input type="hidden" name="id" value={stay} /><input type="hidden" name="source" value={b.source} /><input type="hidden" name="back" value={back} />
        <label className="flex-1 min-w-48">Why it is not damage to charge<input name="reason" required minLength={5} maxLength={500} className={input} /></label><button className={btn2}>Not damage to charge</button></form>}
    </li>)}</ul>
    {role === 'admin' && <details className="mt-3 text-sm"><summary className="cursor-pointer min-h-11 flex items-center font-medium">Release it anyway (Admin)</summary>
      <form action={depositRelease} className="flex flex-wrap gap-2 items-end mt-2"><input type="hidden" name="payment_id" value={payment} /><input type="hidden" name="back" value={back} />
        <label className="flex-1 min-w-48">Why it goes back (kept in the activity)<input name="reason" required minLength={10} maxLength={300} className={input} /></label><button className={btn2}>Release the hold anyway</button></form></details>}
  </>);
}
