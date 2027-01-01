import { btn, Card, Empty, Flash, Head, input, when, words, Rows } from '@/features/portal/ui';
import { FeePlans, type FeePlanRow } from '@/features/portal/FeePlans';
import { day } from '@/lib/dates';
import { termsPublish } from '@/server/actions/staff';
import { door, requireAdmin } from '@/server/session';

type Row = { id: number; audience: string; title: string; summary: string; url: string; published_at: string; by: string | null; acks: number; starts_on: string | null };
// "We've updated our terms": an Admin publishes a short notice; every guest, owner, partner or staff member it is for
// sees a pop-up once and confirms with one click. Each click is logged.
export default async function TermsPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireAdmin('/admin/terms');
  const [rows, fees, sp] = await Promise.all([door<Row[]>(staff, 'admin_read', 'terms_notices'), door<{ notice_days: number; plans: Array<FeePlanRow & { owner_id: string | null }> }>(staff, 'admin_read', 'owner_fee_plans'), searchParams]);
  return (<>
    <Head title="Terms updates" lead="Tell people the terms changed. Each person sees it once and confirms with one click. Owners and partners get an email too." />
    <Flash sp={sp} />
    <Card title="Publish an update">
      <form action={termsPublish} className="grid md:grid-cols-2 gap-3"><input type="hidden" name="back" value="/admin/terms" />
        <label className="text-sm">For<select name="audience" className={input} defaultValue="all">{[['all', 'Everyone'], ['guest', 'Guests'], ['owner', 'Property owners'], ['partner', 'Partners'], ['staff', 'Staff']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="text-sm">The page with the full text<input name="url" defaultValue="/terms" pattern="\/[a-z0-9\/_\-]*" className={input} /></label>
        <label className="text-sm">Starts on (optional)<input name="starts_on" type="date" className={input} /></label>
        <label className="text-sm md:col-span-2">Title<input name="title" required minLength={5} maxLength={120} className={input} /></label>
        <label className="text-sm md:col-span-2">What changed, in plain words<textarea name="summary" required minLength={20} maxLength={1000} rows={4} className={input} /></label>
        <div><button className={btn}>Publish</button></div></form></Card>
    <Card title="The one management fee for every owner"><p className="text-sm mb-2">It changes on the day you pick. Owners with a fee of their own or a signed agreement keep theirs.</p><FeePlans plans={fees.plans.filter((x) => !x.owner_id)} notice={fees.notice_days} back="/admin/terms" /></Card>
    {rows.length === 0 ? <Empty>No terms updates yet.</Empty> : <Card title="Published">
      <Rows id="terms" list={{ order: 'newest' }} className="divide-y divide-[var(--line)] text-sm">{rows.map((r) => <li key={r.id} className="py-2"><strong>{r.title}</strong> for {words(r.audience)}, {when(r.published_at)}{r.by ? ` by ${r.by}` : ''}{r.starts_on ? `, starts ${day(r.starts_on)}` : ''}: {r.acks} confirmed
        <p className="text-[var(--text-2)] break-words">{r.summary}</p></li>)}</Rows></Card>}
  </>);
}
