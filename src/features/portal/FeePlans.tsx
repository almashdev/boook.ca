import { btn2, input } from '@/features/portal/ui';
import { day } from '@/lib/dates';
import { torontoIn } from '@/lib/toronto-day';
import { ownerFeePlan, ownerFeePlanCancel } from '@/server/actions/staff';

export type FeePlanRow = { id: string; pct: number; starts_on: string; reason: string };
/** A management fee that changes on a later day (0262): owners read it by email ten minutes after it is saved, and it starts by itself. No `owner`: the one fee of every owner. */
export function FeePlans({ owner, plans, notice, back }: { owner?: string; plans: FeePlanRow[]; notice: number; back: string }) {
  if (plans.length > 0) return (<ul className="text-sm grid gap-2" data-testid="fee-plan">{plans.map((p) => <li key={p.id} className="flex flex-wrap items-center justify-between gap-2"><span><strong>{p.pct}%</strong> from {day(p.starts_on)}: {p.reason}</span>
    <form action={ownerFeePlanCancel}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="back" value={back} /><button className={btn2}>Take it back</button></form></li>)}</ul>);
  return (<form action={ownerFeePlan} className="grid sm:grid-cols-3 gap-2 items-end" data-testid="fee-plan"><input type="hidden" name="owner_id" value={owner ?? ''} /><input type="hidden" name="back" value={back} />
    <label className="text-sm">New fee %<input name="pct" type="number" inputMode="decimal" min={0} max={100} step="0.5" required className={input} /></label>
    <label className="text-sm">Starts on<input name="from" type="date" required defaultValue={torontoIn(notice)} className={input} /></label>
    <label className="text-sm">Why (staff only)<input name="reason" required minLength={5} maxLength={300} className={input} /></label>
    <div><button className={btn2}>{owner ? 'Plan it and tell the owner' : 'Plan it and tell the owners'}</button></div></form>);
}
