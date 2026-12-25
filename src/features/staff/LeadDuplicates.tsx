import { btn2, Card, when, words } from '@/features/portal/ui';
import { leadMerge } from '@/server/actions/staff';
import { door, type Staff } from '@/server/session';

type Dup = { keep: { id: string; name: string | null; source: string; created_at: string }; other: { id: string; name: string | null; source: string; created_at: string }; same: 'email' | 'phone' };
// Leads that share an email or a phone: merged into the first one (notes and where they came from are kept).
export async function LeadDuplicates({ staff }: { staff: Staff }) {
  if (!['admin', 'sales', 'guest_support'].includes(staff.role)) return null;
  const rows = await door<Dup[]>(staff, 'staff_read', 'lead_duplicates').catch(() => []);
  if (!rows.length) return null;
  return (<Card title={`Possible duplicates (${rows.length})`}>
    <ul className="divide-y divide-[var(--line)] text-sm">{rows.slice(0, 20).map((d) => <li key={d.other.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
      <span className="min-w-0 break-words">{d.other.name ?? 'No name'} ({words(d.other.source)}, {when(d.other.created_at)}) has the same {d.same} as {d.keep.name ?? 'an earlier lead'} ({words(d.keep.source)}, {when(d.keep.created_at)})</span>
      <form action={leadMerge}><input type="hidden" name="keep" value={d.keep.id} /><input type="hidden" name="other" value={d.other.id} /><input type="hidden" name="back" value="/staff/leads" /><button className={btn2}>Merge into the first</button></form></li>)}</ul>
  </Card>);
}
