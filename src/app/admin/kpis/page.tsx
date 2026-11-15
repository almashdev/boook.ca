import { Card, Empty, Head, words } from '@/features/portal/ui';
import { Leaderboard, Scorecard, type Card as ScoreCard, type Leader } from '@/features/people/Scorecard';
import { door, requireAdmin } from '@/server/session';

type Data = { week: string; cards: ScoreCard[]; leaderboard: Leader[] };
// The team's week: every person's scorecard against their role's targets (Settings, kpi_targets) and the Sales board.
// Each person sees their own on My pay.
export default async function Kpis({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const staff = await requireAdmin('/admin/kpis');
  const sp = await searchParams;
  const d = await door<Data>(staff, 'admin_read', 'kpis', { week: sp.week && /^\d{4}-\d{2}-\d{2}$/.test(sp.week) ? sp.week : '' });
  const prev = new Date(`${d.week}T12:00:00Z`); prev.setUTCDate(prev.getUTCDate() - 7);
  return (<>
    <Head title="Team KPIs" lead="Each person's week, Monday to Sunday, against their role's targets. Targets are in Settings. Helped counts every piece of work a person logged." />
    <p className="text-sm mb-3"><a className="underline" href={`/admin/kpis?week=${prev.toISOString().slice(0, 10)}`}>The week before</a>{sp.week ? <> , <a className="underline" href="/admin/kpis">this week</a></> : null}</p>
    <Card title="Sales this month"><Leaderboard rows={d.leaderboard} /></Card>
    {d.cards.length === 0 ? <Empty>Nobody on the team has signed in yet.</Empty> : d.cards.map((c) => <Card key={c.staff_id} title={`${c.name}, ${words(c.role)}`}><Scorecard card={c} /></Card>)}
  </>);
}
