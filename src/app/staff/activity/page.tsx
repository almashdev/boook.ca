import Link from 'next/link';
import { Empty, Head, Table, when } from '@/features/portal/ui';
import { datesInWords } from '@/lib/clock';
import { door, requireStaff } from '@/server/session';

type A = { id: number; at: string; kind: string; summary: string; url: string | null; actor: string | null };
export default async function ActivityPage() {
  const staff = await requireStaff('/staff/activity');
  const rows = await door<A[]>(staff, 'staff_read', 'activity');
  return (<>
    <Head title="Activity" lead="What happened, newest first. Lines carry ids, never contact details." />
    {rows.length === 0 ? <Empty>Nothing has happened yet.</Empty> : (
      <Table head={['When', 'Who', 'What']}>{rows.map((a) => <tr key={a.id} className="border-b border-gray-100"><td className="p-3 whitespace-nowrap">{when(a.at)}</td><td className="p-3">{a.actor ?? 'Website'}</td><td className="p-3">{a.url ? <Link href={a.url} className="underline">{datesInWords(a.summary)}</Link> : datesInWords(a.summary)}</td></tr>)}</Table>)}
  </>);
}
