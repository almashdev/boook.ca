import Link from 'next/link';
import { fillScript, type Board, type BoardRow } from '@almash/kit/steps';
import { Badge, btn2, Card, Empty, Flash, Head, input, when, Rows } from '@/features/portal/ui';
import { ownerNudge, ownerStageOverride } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';

type Row = BoardRow & { place: string; owner: string; first_name: string; owner_page: string };
type B = Omit<Board, 'rows'> & { rows: Row[]; agent: string | null };

// The owner onboarding board (0055; kit steps): every owner's property by step, days at the step, the next action and
// whose it is, a call script per step and a nudge (once a day) when it is the owner's turn. An Admin marks a step done
// or not needed, with a note.
export default async function OnboardingBoard({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireStaff('/staff/owners/onboarding');
  const [sp, b] = await Promise.all([searchParams, door<B>(staff, 'staff_read', 'owner_board')]);
  const back = '/staff/owners/onboarding';
  const open = b.rows.filter((r) => r.stage);
  const nudger = ['admin', 'sales', 'guest_support'].includes(staff.role);
  return (<>
    <Head title="Owner onboarding" lead={`Every property, step by step. A step open for ${b.stall_days} days alerts Admins and Sales.`} />
    <p className="text-sm mb-4"><Link className="underline" href="/staff/owners">Back to Owners</Link></p>
    <Flash sp={sp} />
    {b.stages.map((st) => {
      const rows = open.filter((r) => r.stage === st.code);
      return (
        <Card key={st.code} title={`${st.label} (${rows.length})`}>
          <p className="text-xs text-[var(--text-2)] mb-2">Who acts: {st.actor === 'owner' ? 'the owner' : st.actor === 'ops' ? 'Operations' : st.actor === 'sales' ? 'Sales' : 'an Admin'}. Usually {st.expected.toLowerCase()}.</p>
          {rows.length === 0 ? <Empty>Nobody at this step.</Empty> : <Rows id={`onboarding-${st.code}`.replaceAll('_', '-')} className="divide-y divide-[var(--line)]">{rows.map((r) => (
            <li key={r.subject_id} className="py-3 grid gap-2">
              <div className="flex flex-wrap justify-between gap-2"><span className="min-w-0 break-words"><Link className="underline font-medium" href={r.owner_page}>{r.place}</Link> <span className="text-sm text-[var(--text-2)]">{r.owner}</span></span>
                <span className="flex gap-2 items-center text-sm">{r.stalled ? <Badge tone="warn">{r.days_in_stage} days</Badge> : <Badge>{r.days_in_stage} days</Badge>}{r.nudges > 0 && <span className="text-[var(--text-2)]">nudged {r.nudges}, last {when(r.last_nudge_at)}</span>}</span></div>
              <p className="text-sm">Next: {r.next_action}</p>
              <details className="text-sm"><summary className="cursor-pointer underline">Call script</summary><p className="mt-1 whitespace-pre-line">{fillScript(st.call_script, { first_name: r.first_name, agent: b.agent ?? '', place: r.place })}</p></details>
              <div className="flex flex-wrap gap-2 items-end">
                {nudger && st.actor === 'owner' && <form action={ownerNudge}><input type="hidden" name="listing_id" value={r.subject_id} /><input type="hidden" name="back" value={back} /><button className={btn2}>Send a nudge</button></form>}
                {staff.role === 'admin' && <details><summary className={`${btn2} cursor-pointer list-none`}>Mark this step</summary>
                  <form action={ownerStageOverride} className="mt-2 grid gap-2"><input type="hidden" name="listing_id" value={r.subject_id} /><input type="hidden" name="code" value={st.code} /><input type="hidden" name="back" value={back} />
                    <label className="text-sm">Mark it<select name="status" className={input} defaultValue="done"><option value="done">Done</option><option value="not_needed">Not needed</option></select></label>
                    <label className="text-sm">Why (kept with the step)<input name="note" required minLength={3} maxLength={300} className={input} /></label><button className={btn2}>Save</button></form></details>}
              </div>
            </li>))}</Rows>}
        </Card>);
    })}
    <Card title={`Live (${b.rows.length - open.length})`}><p className="text-sm text-[var(--text-2)]">Properties with every step done.</p></Card>
  </>);
}
