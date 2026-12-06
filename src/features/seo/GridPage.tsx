import Link from 'next/link';
import { breadcrumbs, faq } from '@almash/kit/seo';
import { JsonLd } from '@/features/seo/JsonLd';
import { SITE } from '@/lib/site-seo';
import { PlaceBoard } from '@/features/seo/PlaceBoard';
import type { GridPage as Page } from '@/lib/seo-grid/engine';

// One page of the SEO grid (REQ-071). Every sentence comes from the dimension tables and the place data; see src/lib/seo-grid.
export function GridView({ page }: { page: Page }) {
  const crumbs = page.trail.map(([name, href]) => [name, href ?? page.path] as [string, string]);
  return (
    <div className="min-h-dvh bg-white pt-24 pb-16">
      <JsonLd nodes={[breadcrumbs(SITE, crumbs, page.path), page.faqs.length >= 3 ? faq(page.faqs) : null]} />
      <div className="container mx-auto px-6 max-w-5xl">
        <nav aria-label="Breadcrumb" className="text-sm text-gray-500 mb-6">{page.trail.map(([name, href], i) => <span key={`${name}${i}`}>{i > 0 && ' / '}{href ? <Link href={href} className="hover:text-[#0A0A0A]">{name}</Link> : <span className="text-[#0A0A0A]">{name}</span>}</span>)}</nav>
        <h1 className="text-3xl md:text-5xl font-bold text-[#0A0A0A] mb-4">{page.h1}</h1>
        <p className="text-lg text-gray-700 mb-8 max-w-3xl">{page.lead}</p>
        <p className="mb-10"><Link href={page.cta.href} className="inline-block px-6 py-3 bg-[#0A0A0A] text-white font-medium">{page.cta.label}</Link></p>
        <PlaceBoard path={page.path} />
        {page.table && (
          <div className="mb-12 overflow-x-auto"><table className="w-full text-left border border-gray-200"><caption className="text-left font-semibold text-[#0A0A0A] mb-2">{page.table.caption}</caption>
            <thead><tr>{page.table.head.map((h, i) => <th key={`${h}${i}`} className="border-b border-gray-200 p-3 text-sm text-gray-500">{h}</th>)}</tr></thead>
            <tbody>{page.table.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={`border-b border-gray-100 p-3 ${j === 0 ? 'font-medium text-[#0A0A0A]' : 'text-gray-700'}`}>{c}</td>)}</tr>)}</tbody></table></div>
        )}
        {page.sections.map((s) => (
          <section key={s.h} className="mb-10 max-w-3xl"><h2 className="text-2xl font-bold text-[#0A0A0A] mb-3">{s.h}</h2>
            {s.p?.map((t) => <p key={t} className="text-gray-700 mb-3">{t}</p>)}
            {s.ul && <ul className="list-disc pl-6 text-gray-700 space-y-1">{s.ul.map((t) => <li key={t}>{t}</li>)}</ul>}
          </section>
        ))}
        {page.faqs.length > 0 && (<section className="mb-12 max-w-3xl"><h2 className="text-2xl font-bold text-[#0A0A0A] mb-4">Questions</h2>
          {page.faqs.map((x) => <div key={x.question} className="border-b border-gray-200 py-4"><h3 className="font-semibold text-[#0A0A0A] mb-1">{x.question}</h3><p className="text-gray-700">{x.answer}</p></div>)}</section>)}
        {page.links.map((g) => (
          <section key={g.title} className="mb-8"><h2 className="text-xl font-bold text-[#0A0A0A] mb-3">{g.title}</h2>
            <ul className="grid md:grid-cols-2 gap-2">{g.links.map((l) => <li key={l.href}><Link href={l.href} className="underline hover:text-[#C9A84C]">{l.label}</Link></li>)}</ul></section>
        ))}
        {page.credit && <p className="text-xs text-gray-500 mt-10">{page.credit}</p>}
      </div>
    </div>
  );
}

/** A hub: a heading, an intro and groups of links. */
export function HubView({ h1, intro, trail, groups }: { h1: string; intro: string; trail: Array<[string, string?]>; groups: Array<{ title: string; links: Array<{ href: string; label: string }> }> }) {
  return <GridView page={{ path: '/', canonical: '/', title: h1, description: intro, h1, lead: intro, trail, sections: [], faqs: [], links: groups, cta: { label: 'Browse stays', href: '/book' }, facts: 0, credit: null }} />;
}
