import { stepFix } from '@/server/actions/staff';
import { btn2, Card, input, when } from '@/features/portal/ui';
import { STEP_NOTE, stepRows, type StepTimesFacts } from '@/lib/stay-steps';

export type Steps = StepTimesFacts;
/** The recorded check-in and check-out, with the two ways to put them right (0287). The app says the same (server/mobile/staff/pages.ts, stepTimes). */
export function StepTimes({ id, back, status, steps, checkIn, checkOut }: { id: string; back: string; status: string; steps: Steps; checkIn: string; checkOut: string }) {
  const rows = stepRows(status, steps, checkIn, checkOut);
  if (!rows.length) return null;
  const hidden = (step: string, op: string) => <><input type="hidden" name="id" value={id} /><input type="hidden" name="back" value={back} /><input type="hidden" name="step" value={step} /><input type="hidden" name="op" value={op} /></>;
  const why = <label className="text-sm">Why (kept on the stay)<input name="reason" required minLength={5} maxLength={300} className={input} /></label>;
  return (<Card title="Check-in and check-out times">
    <p className="text-sm text-[var(--text-2)] mb-2">{STEP_NOTE}</p>
    <ul className="divide-y divide-[var(--line)] text-sm" data-testid="step-times">{rows.map((x) => <li key={x.step} className="py-2 flex flex-wrap items-start justify-between gap-x-6 gap-y-1">
      <span>{x.name}: <strong>{x.at ? when(x.at) : 'not recorded'}</strong></span>
      <span className="flex flex-wrap gap-x-6 gap-y-1">
        <details><summary className="underline cursor-pointer">{x.at ? `Change the ${x.word} time` : `Record the ${x.word} time`}</summary><form action={stepFix} className="grid gap-2 mt-2 max-w-xs">{hidden(x.step, 'set')}
          <label className="text-sm">Day it happened<input type="date" name="day" required defaultValue={x.day} className={input} /></label>
          <label className="text-sm">Time it happened<input type="time" name="time" required defaultValue={x.time} className={input} /></label>{why}<div><button className={btn2}>Save the time</button></div></form></details>
        {x.undo && <details><summary className="underline cursor-pointer">Take back the {x.word}</summary><form action={stepFix} className="grid gap-2 mt-2 max-w-xs">{hidden(x.step, 'undo')}{why}<div><button className={btn2}>Take it back</button></div></form></details>}
      </span>{x.stop && <p className="w-full text-xs text-[var(--text-2)]">{x.stop}</p>}</li>)}</ul></Card>);
}
