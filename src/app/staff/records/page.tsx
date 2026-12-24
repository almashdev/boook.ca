import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Head } from '@/features/portal/ui';
import { RecordSearch } from '@/features/staff/RecordSearch';
import { isKind, kindsFor, type Records } from '@/lib/records';
import { door, requireStaff } from '@/server/session';

// Stays, payments and guests (0106): search by words, status and dates, and take the list as a file. The words are sent in a form post,
// never in the address.
export default async function RecordsPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const staff = await requireStaff('/staff/records');
  const kinds = kindsFor(staff.role);
  if (!kinds.length) redirect('/staff');
  const want = (await searchParams).kind, kind = isKind(want) && kinds.includes(want) ? want : kinds[0]!;
  const first = await door<Records>(staff, 'staff_read', 'records', { kind });
  return (<>
    <Head title="Search and files" lead="Find a stay, a payment or a guest, and take the list as a spreadsheet file. Every file taken is in the audit log." />
    {kinds.length > 1 && <p className="flex flex-wrap gap-2 mb-4">{kinds.map((k) => <Link key={k} href={`/staff/records?kind=${k}`} aria-current={k === kind ? 'page' : undefined} className={`px-3 py-1.5 text-sm border capitalize ${k === kind ? 'bg-[var(--black)] text-[var(--white)] border-[var(--black)]' : 'bg-[var(--bg)] border-[var(--grey-300)]'}`}>{k}</Link>)}</p>}
    <RecordSearch key={kind} kind={kind} first={first} />
  </>);
}
