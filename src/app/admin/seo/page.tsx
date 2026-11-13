import Link from 'next/link';
import { Badge, btn2, Card, Empty, Flash, Head, Table, when } from '@/features/portal/ui';
import { citySet } from '@/server/actions/staff';
import { door, requireAdmin } from '@/server/session';

type Seo = { cities: Array<{ id: string; name: string; region: string; active: boolean; properties: number }>; pages: Array<{ path: string; title: string; lastmod: string }>;
  indexnow: Array<{ path: string; queued_at: string; sent_at: string | null; outcome: string | null }>; search_console: { status: string; last_sync_at: string | null; clicks: number; impressions: number } | null };
export default async function SeoPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireAdmin('/admin/seo');
  const d = await door<Seo>(staff, 'admin_read', 'seo');
  return (<>
    <Head title="SEO" lead="Place pages are indexed only when they pass the quality gate: at least 3 real properties and 8 page facts." />
    <Flash sp={await searchParams} />
    <Card title="Cities">
      <Table head={['City', 'Real properties', 'Place pages', '']}>{d.cities.map((c) => (
        <tr key={c.id} className="border-b border-gray-100"><td className="p-3 font-medium">{c.name}, {c.region}</td><td className="p-3">{c.properties}</td><td className="p-3">{c.active ? <Badge tone="dark">On</Badge> : <Badge>Off</Badge>}</td>
          <td className="p-3"><form action={citySet}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="active" value={String(!c.active)} /><input type="hidden" name="back" value="/admin/seo" /><button className={btn2}>{c.active ? 'Turn pages off' : 'Turn pages on'}</button></form></td></tr>))}</Table>
      <p className="text-xs text-gray-600 mt-2">Off removes the city&apos;s place pages from the sitemap and answers 404 for them. Listings and data stay.</p>
    </Card>
    <Card title={`Indexed place pages (${d.pages.length})`}>{d.pages.length === 0 ? <Empty>None yet. A page appears when a type has 3 real, live properties in a place.</Empty> : <ul className="text-sm space-y-1">{d.pages.map((p) => <li key={p.path}><Link href={p.path} className="underline">{p.title}</Link> <span className="text-gray-500">{p.path}</span></li>)}</ul>}</Card>
    <Card title="Search Console"><p className="text-sm">{d.search_console?.status === 'connected' ? `Connected. Last sync ${when(d.search_console.last_sync_at)}: ${d.search_console.clicks} clicks, ${d.search_console.impressions} impressions in 28 days.` : 'Not connected yet. It is an owner step on deploy day (docs/handoff/OWNER_STEPS.md); the tables are ready.'}</p></Card>
    <Card title="IndexNow log">{d.indexnow.length === 0 ? <Empty>Nothing queued. A change to a real listing queues its pages.</Empty> : (
      <Table head={['Page', 'Queued', 'Sent', 'Answer']}>{d.indexnow.map((q) => <tr key={q.path + q.queued_at} className="border-b border-gray-100"><td className="p-3">{q.path}</td><td className="p-3 whitespace-nowrap">{when(q.queued_at)}</td><td className="p-3 whitespace-nowrap">{q.sent_at ? when(q.sent_at) : 'Waiting'}</td><td className="p-3">{q.outcome ?? ''}</td></tr>)}</Table>)}</Card>
  </>);
}
