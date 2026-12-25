import Link from 'next/link';
import { breadcrumbs } from '@almash/kit/seo';
import { JsonLd } from '@/features/seo/JsonLd';
import { meta } from '@/features/seo/meta';
import { Crumbs, KindTabs, FindShell } from '@/features/supply/ui';
import { CREDIT, KINDS, REGIONS, type PublicKind } from '@/features/supply/words';
import { EXAMPLES } from '@/lib/examples';
import { SITE } from '@/lib/site-seo';
import { findRegions } from '@/server/supply';

export const metadata = meta({ title: 'Local Stays, Boats and Chauffeurs in Canada', path: '/find',
  description: 'Small motels, inns and cottages, boat and jet ski rentals and chauffeurs across Canada. Pick a province, ask for your dates, and the business answers you.' });
// built on request: a page made at build time has no database behind it and would open empty after every deploy (the counts are cached)
export const dynamic = 'force-dynamic';

export default async function FindHub() {
  const kinds = Object.keys(KINDS) as PublicKind[];
  const counts = await Promise.all(kinds.map((k) => findRegions(k).catch(() => [])));
  return (<FindShell>
    <JsonLd nodes={[breadcrumbs(SITE, [['Home', '/'], ['Local businesses']], '/find')]} />
    <Crumbs trail={[['Home', '/'], ['Local businesses']]} />
    <h1 className="text-3xl md:text-5xl font-bold text-[#0A0A0A] mb-4">Local stays, boats and chauffeurs in Canada</h1>
    <p className="text-lg text-gray-700 mb-8 max-w-3xl">Small businesses across the country. Open one to see what it offers and how to ask for your dates.</p>
    <KindTabs />
    <div className="grid gap-6 md:grid-cols-2">{kinds.map((k, i) => (
      <section key={k} className="border border-gray-200 p-5"><h2 className="text-xl font-semibold mb-1"><Link href={`/find/${KINDS[k].path}`} className="underline">{KINDS[k].plural}</Link></h2><p className="text-sm text-gray-600 mb-4">{KINDS[k].lead}.</p>
        {counts[i]!.length ? <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,9rem),1fr))] gap-2 text-sm">{counts[i]!.filter((r) => REGIONS[r.region]).map((r) => <li key={r.region}><Link href={`/find/${KINDS[k].path}/${r.region.toLowerCase()}`} className="underline">{REGIONS[r.region]}</Link> <span className="text-gray-600">{r.n.toLocaleString('en-CA')}</span></li>)}</ul>
          : <p className="text-sm text-gray-600">The first ones are being added.</p>}
      </section>))}</div>
    <p className="mt-10"><Link href="/post-a-listing" className="underline font-medium">Do you rent one of these out? Add your listing for free.</Link></p>
    <p className="text-xs text-gray-600 mt-10">{CREDIT}</p>
    <details className="text-xs text-gray-600 mt-3"><summary className="cursor-pointer py-2">Who made the example pictures</summary><ul className="grid gap-1 sm:grid-cols-2">{EXAMPLES.map((e) => <li key={e.src}><a href={e.page} rel="nofollow noopener" className="underline [overflow-wrap:anywhere]">{e.src.slice(10, -4).replace('-', ' ')}: {e.by}, {e.licence}</a></li>)}</ul><p className="mt-2">From Wikimedia Commons, made smaller, with number plates blurred.</p></details>
  </FindShell>);
}
