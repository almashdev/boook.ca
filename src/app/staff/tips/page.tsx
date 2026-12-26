import { Badge, btn2, Card, Empty, Flash, Head, input, when, words, Rows } from '@/features/portal/ui';
import { dollars } from '@/lib/money';
import { tipSharePaid } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';

type Share = { id: string; staff: string; role: string; cents: number; number: string; paid_at: string | null; paid_ref: string | null; on_run: boolean; at: string };
// Tips guests left for the team, split between the salesperson and the cleaner. Shares on a CAD pay line go out with
// the pay run; the rest Finance pays and records here. Everyone else sees their own shares.
export default async function TipsPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireStaff('/staff/tips');
  const [d, sp] = await Promise.all([door<{ shares: Share[] }>(staff, 'staff_read', 'tips'), searchParams]);
  const finance = staff.role === 'finance' || staff.role === 'admin';
  return (<>
    <Head title="Tips" lead="Tips from guests after their stay, split between the salesperson and the cleaner." />
    <Flash sp={sp} />
    {d.shares.length === 0 ? <Empty>No tips in the last six months yet.</Empty> : <Card>
      <Rows id="tips" list={{ order: 'newest' }} className="divide-y divide-[var(--line)] text-sm">{d.shares.map((t) => <li key={t.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0 break-words"><strong>{dollars(t.cents, true)}</strong> to {t.staff} ({words(t.role)}), stay {t.number}, {when(t.at)}</span>
        {t.paid_at ? <Badge tone="dark">paid {t.paid_ref ? `(${t.paid_ref})` : ''}</Badge> : t.on_run ? <Badge tone="gold">on the pay run</Badge> : finance
          ? <form action={tipSharePaid} className="flex flex-wrap gap-2 items-end"><input type="hidden" name="id" value={t.id} /><input type="hidden" name="back" value="/staff/tips" /><label className="text-sm">How it was paid<input name="ref" required minLength={3} maxLength={120} className={input} /></label><button className={btn2}>Record paid</button></form>
          : <Badge>to be paid</Badge>}</li>)}</Rows></Card>}
  </>);
}
