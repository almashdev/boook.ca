import { Badge, Card, Empty, Flash, Head, Rows, Table, when, words } from '@/features/portal/ui';
import type { Stub } from '@/features/staff/pay-statement';
import { Leaderboard, Scorecard, type Card as ScoreCard, type Leader } from '@/features/people/Scorecard';
import { dollars } from '@/lib/money';
import { door, requireStaff } from '@/server/session';
import { day, dayRange } from '@/lib/dates';
import { monthName } from '@/lib/clock';

type Comm = { id: string; number: string; listing: string; check_out: string; kind: string; month: string; nights: number; bps: number; amount_cents: number; status: string; paid_method: string | null; paid_ref: string | null };
type Data = { card: ScoreCard; leaderboard: Leader[] | null; commissions: Comm[]; stubs: Stub[] };
type Tip = { id: string; role: string; cents: number; number: string; paid_at: string | null; paid_ref: string | null; on_run: boolean; at: string };
const STATUS: Record<string, string> = { accrued: 'Counting (the month is open)', approved: 'Approved, to be paid', paid: 'Paid' };

// Everyone's own page: this week's scorecard, the Sales leaderboard (Sales), commissions and pay statements.
export default async function MyPay({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireStaff('/staff/pay');
  const sp = await searchParams;
  // Finance and Admins read every share on Tips; anyone else gets their own only, so it shows here the moment a guest tips
  const all = staff.role === 'finance' || staff.role === 'admin';
  const [d, t] = await Promise.all([door<Data>(staff, 'staff_read', 'my_pay', {}), all ? { shares: [] } : door<{ shares: Tip[] }>(staff, 'staff_read', 'tips')]);
  return (<>
    <Head title="My pay and scorecard" lead="Your week, commissions and pay statements. Only you and Finance see your money." />
    <Flash sp={sp} />
    <Card title={`This week (from ${day(d.card.week)})`}><Scorecard card={d.card} /></Card>
    {d.leaderboard && <Card title="Sales this month"><Leaderboard rows={d.leaderboard} /></Card>}
    {(staff.role === 'sales' || d.commissions.length > 0) && <Card title="My commissions">
      <p className="text-xs text-[var(--text-2)] mb-2">You earn on each completed stay credited to you, once it is paid in full. The month&apos;s tier covers all its stays. A refund after approval shows as an adjustment.</p>
      {d.commissions.length === 0 ? <Empty>No commission yet. The first Sales person to send the offer is credited.</Empty> : (
        <Table head={['Stay', 'Month', 'Nights', 'Rate', 'Amount', 'Status']}>{d.commissions.map((c) => <tr key={c.id} className="border-b border-[var(--line)]">
          <td className="p-3">{c.number}, {c.listing}{c.kind === 'adjust' ? ' (adjustment)' : ''}</td><td className="p-3">{monthName(c.month)}</td><td className="p-3">{c.nights}</td><td className="p-3">{c.bps / 100}%</td>
          <td className="p-3">{dollars(c.amount_cents, true)}</td><td className="p-3">{STATUS[c.status] ?? words(c.status)}{c.paid_method ? `, by ${words(c.paid_method)}` : ''}</td></tr>)}</Table>)}</Card>}
    {t.shares.length > 0 && <Card title="My tips"><Rows id="my-tips" list={{ order: 'newest' }} className="divide-y divide-[var(--line)] text-sm">{t.shares.map((x) => <li key={x.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
      <span className="min-w-0 break-words"><strong>{dollars(x.cents, true)}</strong> ({words(x.role)}), stay {x.number}, {when(x.at)}</span>
      {x.paid_at ? <Badge tone="dark">paid {x.paid_ref ? `(${x.paid_ref})` : ''}</Badge> : x.on_run ? <Badge tone="gold">on the pay run</Badge> : <Badge>to be paid</Badge>}</li>)}</Rows></Card>}
    <Card title="My pay statements">{d.stubs.length === 0 ? <Empty>Your pay statements show here once a pay run is approved.</Empty> : (
      <Table head={['Period', 'Salary', 'Hours', 'Commission', 'Tips', 'Adjustment', 'Total', 'Paid', 'Statement']}>{d.stubs.map((x) => <tr key={x.id} className="border-b border-[var(--line)]">
        <td className="p-3 whitespace-nowrap">{dayRange(x.start, x.end)}</td><td className="p-3">{dollars(x.salary_cents, true)}</td><td className="p-3">{x.hours > 0 ? `${x.hours} at ${dollars(x.hourly_cents, true)}` : ''}</td>
        <td className="p-3">{dollars(x.commission_cents, true)}</td><td className="p-3">{x.tip_cents ? dollars(x.tip_cents, true) : ''}</td><td className="p-3">{x.adjust_cents ? `${dollars(x.adjust_cents, true)} (${x.adjust_note})` : ''}</td>
        <td className="p-3 font-semibold">{dollars(x.total_cents, true)} {x.currency}</td><td className="p-3">{x.paid_at ? `${day(x.paid_at)}, ${words(x.paid_method)}` : 'Approved, on its way'}</td><td className="p-3"><a className="underline" href={`/api/staff/pay-statement/${x.id}`}>PDF</a></td></tr>)}</Table>)}</Card>
  </>);
}
