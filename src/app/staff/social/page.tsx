import { Badge, btn, btn2, Card, Empty, Flash, Head, input, words } from '@/features/portal/ui';
import { socialDo } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';

type Post = { id: string; channel: string; day: string; theme: string; caption: string; path: string | null; status: string; by: string | null; posted_url: string | null };
type Plan = { month: string; months: string[]; counts: Record<string, number>; rows: Post[] };

// The social content plan: written by itself each month for every channel, approved here. Nothing is posted that was
// not approved; an edited post goes back to draft.
export default async function SocialPage({ searchParams }: { searchParams: Promise<{ month?: string; error?: string; ok?: string }> }) {
  const staff = await requireStaff('/staff/social');
  const sp = await searchParams;
  const month = sp.month && /^\d{4}-\d{2}-\d{2}$/.test(sp.month) ? sp.month : '';
  const plan = await door<Plan>(staff, 'staff_read', 'social', { month });
  const back = `/staff/social?month=${plan.month}`;
  const next = new Date(`${plan.month}T12:00:00Z`); next.setUTCMonth(next.getUTCMonth() + 1);
  return (<>
    <Head title="Social plan" lead={`${new Date(`${plan.month}T12:00:00Z`).toLocaleDateString('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' })}: ${plan.counts.draft ?? 0} to approve, ${plan.counts.approved ?? 0} approved, ${plan.counts.posted ?? 0} posted`}>
      <form action={socialDo}><input type="hidden" name="do" value="generate" /><input type="hidden" name="month" value={next.toISOString().slice(0, 10)} /><input type="hidden" name="back" value={back} /><button className={btn2}>Write next month&apos;s plan</button></form>
    </Head>
    <Flash sp={sp} />
    {plan.months.length > 1 && <p className="text-sm mb-3 flex flex-wrap gap-3">{plan.months.map((m) => <a key={m} href={`/staff/social?month=${m}`} className={m === plan.month ? 'font-bold' : 'underline'}>{m.slice(0, 7)}</a>)}</p>}
    {plan.rows.length === 0 ? <Empty>No plan for this month yet. It is written by itself from the 20th of the month before, or press the button above.</Empty> : <>
      {(plan.counts.draft ?? 0) > 0 && <form action={socialDo} className="mb-3"><input type="hidden" name="do" value="approve_all" /><input type="hidden" name="id" value={plan.rows.find((r) => r.status === 'draft')?.id} /><input type="hidden" name="back" value={back} /><button className={btn}>Approve every draft</button></form>}
      {plan.rows.map((r) => <Card key={r.id} title={`${r.day} ${words(r.channel)}: ${r.theme}`}>
        <p className="mb-2"><Badge tone={r.status === 'approved' ? 'dark' : r.status === 'draft' ? 'gold' : r.status === 'rejected' ? 'warn' : 'plain'}>{words(r.status)}</Badge>{r.by ? ` by ${r.by}` : ''}{r.path ? <> · links to <a href={r.path} className="underline">{r.path}</a></> : null}</p>
        {r.status !== 'posted' ? <form action={socialDo} className="grid gap-2"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} />
          <label className="text-sm">Caption<textarea name="caption" rows={4} defaultValue={r.caption} maxLength={2200} className={input} /></label>
          <div className="flex flex-wrap gap-2"><button name="do" value="save" className={btn2}>Save the edit</button>{r.status !== 'approved' && <button name="do" value="approve" className={btn}>Approve</button>}{r.status !== 'rejected' && <button name="do" value="reject" className={btn2}>Reject</button>}</div></form>
          : <p className="text-sm whitespace-pre-line break-words">{r.caption}</p>}
        {r.status === 'approved' && <form action={socialDo} className="flex flex-wrap gap-2 items-end mt-3"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="do" value="posted" /><input type="hidden" name="back" value={back} />
          <label className="text-sm grow">Link to the post (optional)<input name="url" type="url" inputMode="url" className={input} /></label><button className={btn2}>Mark posted</button></form>}
        {r.posted_url && <p className="text-sm mt-2"><a href={r.posted_url} className="underline" target="_blank" rel="noopener">See the post</a></p>}
      </Card>)}</>}
  </>);
}
