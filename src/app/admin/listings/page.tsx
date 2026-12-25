import Link from 'next/link';
import { Badge, btn, Empty, Head, Table, when } from '@/features/portal/ui';
import { dollars } from '@/lib/money';
import { door, requireAdmin } from '@/server/session';

type Row = { id: string; slug: string; title: string; category: string; status: string; is_sample: boolean; city: string | null; price_cents: number; price_unit: string; available: boolean; updated_at: string; waiting: number };
export default async function ListingsPage() {
  const staff = await requireAdmin('/admin/listings');
  const rows = await door<Row[]>(staff, 'staff_read', 'listings');
  const real = rows.filter((r) => !r.is_sample).length;
  return (<>
    <Head title="Listings" lead={`${real} real, ${rows.length - real} sample. Sample items are labelled on the site, stay out of the sitemap and place pages, and never take a stay.`}><Link href="/admin/listings/new" className={btn}>Add a listing</Link></Head>
    {rows.length === 0 ? <Empty>No listings yet. Add the first one.</Empty> : (
      <Table head={['Title', 'Category', 'City', 'Price', 'State', 'Waiting for dates', 'Changed']}>{rows.map((r) => (
        <tr key={r.id} className="border-b border-gray-100"><td className="p-3 font-medium"><Link href={`/admin/listings/${r.id}`} className="underline">{r.title}</Link></td><td className="p-3 capitalize">{r.category}</td><td className="p-3">{r.city ?? ''}</td>
          <td className="p-3 whitespace-nowrap">{dollars(r.price_cents)} / {r.price_unit}</td><td className="p-3"><Badge tone={r.status === 'live' ? 'dark' : 'plain'}>{r.status}</Badge> {r.is_sample && <Badge tone="gold">Sample</Badge>}</td><td className="p-3">{r.waiting > 0 ? <Link href={`/admin/listings/${r.id}#waits`} className="underline">{r.waiting} {r.waiting === 1 ? 'person' : 'people'}</Link> : ''}</td><td className="p-3 whitespace-nowrap">{when(r.updated_at)}</td></tr>))}</Table>)}
  </>);
}
