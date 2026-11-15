import { Badge } from '@/features/portal/ui';

export type Kpi = { key: string; label: string; value: number | null; target: number | null; unit: 'count' | 'pct' | 'nights' | 'min'; met: boolean | null };
export type Card = { staff_id: string; name: string; role: string; week: string; kpis: Kpi[]; helped: number };
export type Leader = { name: string; nights: number; stays: number; me: boolean };

const show = (v: number | null, unit: Kpi['unit']) => (v === null ? 'No cases yet' : unit === 'pct' ? `${v}%` : unit === 'min' ? `${v} min` : unit === 'nights' ? `${v} nights` : String(v));

// One person's week: each KPI with its target, met or not (a rate with no cases is neither), and Helped: every piece
// of work they logged, the thanks support roles get in place of commission.
export function Scorecard({ card }: { card: Card }) {
  return (<div>
    <ul className="grid sm:grid-cols-2 gap-2">{card.kpis.map((k) => (
      <li key={k.key} className="border border-[var(--line)] bg-[var(--bg)] p-3">
        <p className="text-xs text-[var(--text-2)]">{k.label}</p>
        <p className="text-lg font-semibold">{show(k.value, k.unit)}</p>
        <p className="text-xs">{k.target === null ? 'For the record' : `Target ${show(k.target, k.unit)}`} {k.met === true && <Badge tone="dark">met</Badge>} {k.met === false && <Badge tone="warn">below target</Badge>}</p>
      </li>))}
      <li className="border border-[var(--line)] bg-[var(--bg)] p-3"><p className="text-xs text-[var(--text-2)]">Helped (actions you logged this week)</p><p className="text-lg font-semibold">{card.helped}</p><p className="text-xs">Thank you.</p></li>
    </ul>
  </div>);
}

export function Leaderboard({ rows }: { rows: Leader[] }) {
  if (rows.length === 0) return <p className="text-sm text-[var(--text-2)]">No Sales people yet.</p>;
  return (<ol className="text-sm divide-y divide-[var(--line)]">{rows.map((r, i) => (
    <li key={r.name + i} className={`py-2 flex justify-between ${r.me ? 'font-semibold' : ''}`}><span>{i + 1}. {r.name}{r.me ? ' (you)' : ''}</span><span>{r.nights} nights, {r.stays} stays</span></li>))}</ol>);
}
