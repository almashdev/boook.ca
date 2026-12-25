import Link from 'next/link';
import { breadcrumbs, faq } from '@almash/kit/seo';
import { VizBoard, VizFaq, type VizSection, type VizStat } from '@almash/kit/seo-viz';
import { JsonLd } from '@/features/seo/JsonLd';
import { KindBar } from '@/features/site/KindBar';
import { SITE } from '@/lib/site-seo';
import { PlaceBoard } from '@/features/seo/PlaceBoard';
import { BOOOK } from '@/lib/seo-grid/defs';
import type { GridPage as Page } from '@/lib/seo-grid/engine';


const iconFor = (h: string): string => /coming soon| in |^About /i.test(h) ? 'pin' : /Planning this for/i.test(h) ? 'users' : 'check';
const POP = /^Population: ([\d,]+) people \(GeoNames\)\.$/;
const NEAR = /^(.+) is about (under 1 km|\d+ km) away\.$/;

/** One page's sections, table and figures as board cards. Every sentence stays as text; the figures it states are also drawn. */
export function boardSections(page: Page): VizSection[] {
  const out: VizSection[] = [];
  if (page.table) out.push({ id: 'table', heading: page.table.caption, icon: 'chart', paras: [], table: { head: page.table.head, rows: page.table.rows } });
  page.sections.forEach((s, i) => {
    const paras = [...(s.p ?? []), ...(s.ul ?? [])];
    const sec: VizSection = { id: `s${i}`, heading: s.h, icon: iconFor(s.h), paras };
    const stats: VizStat[] = [];
    const bars: Array<{ label: string; value: number; text: string }> = [];
    for (const t of s.ul ?? []) {
      const pop = POP.exec(t), near = NEAR.exec(t);
      if (pop) stats.push({ value: pop[1]!, label: 'people (GeoNames)', icon: 'users', key: true });
      else if (near) bars.push({ label: near[1]!, value: near[2] === 'under 1 km' ? 0.5 : Number.parseInt(near[2]!, 10), text: near[2]! });
    }
    if (stats.length) sec.stats = stats;
    if (bars.length) sec.chart = { caption: 'Distance away', bars };
    out.push(sec);
  });
  return out;
}

// One page of the SEO grid (REQ-071). Every sentence comes from the dimension tables and the place data; see src/lib/seo-grid.
export function GridView({ page, children }: { page: Page; children?: React.ReactNode }) {
  const crumbs = page.trail.map(([name, href]) => [name, href ?? page.path] as [string, string]);
  return (
    <div className="min-h-dvh bg-white pt-24 pb-16">
      <JsonLd nodes={[breadcrumbs(SITE, crumbs, page.path), page.faqs.length >= 3 ? faq(page.faqs) : null]} />
      <div className="container mx-auto px-6 max-w-5xl seo-body">
        <nav aria-label="Breadcrumb" className="text-sm text-gray-500 mb-6">{page.trail.map(([name, href], i) => <span key={`${name}${i}`}>{i > 0 && ' / '}{href ? <Link href={href} className="hover:text-[#0A0A0A]">{name}</Link> : <span className="text-[#0A0A0A]">{name}</span>}</span>)}</nav>
        <h1 className="text-3xl md:text-5xl font-bold text-[#0A0A0A] mb-4">{page.h1}</h1>
        <p className="text-lg text-gray-700 mb-8 max-w-3xl">{page.lead}</p>
        <KindBar />
        <p className="mb-10"><Link href={page.cta.href} className="inline-block px-6 py-3 bg-[#0A0A0A] text-white font-medium">{page.cta.label}</Link></p>
        {children}
        <PlaceBoard path={page.path} />
        <div className="mb-10"><VizBoard sections={boardSections(page)} /></div>
        <div className="mb-10"><VizFaq items={page.faqs} /></div>
        {page.links.length > 0 && <div className="mb-10"><VizBoard sections={page.links.map((g, i) => ({ id: `links-${i}`, heading: g.title, icon: 'arrow', paras: [], links: g.links }))} idPrefix="vzl" glanceTitle="" /></div>}
        {page.credit && <p className="text-xs text-gray-500 mt-10">{page.credit}</p>}
      </div>
    </div>
  );
}

/** A hub: a heading, an intro, what there is now (children) and groups of links. */
export function HubView({ h1, intro, trail, groups, cta = BOOOK.cta, children }: { children?: React.ReactNode; h1: string; intro: string; trail: Array<[string, string?]>; cta?: Page['cta']; groups: Array<{ title: string; links: Array<{ href: string; label: string }> }> }) {
  return <GridView page={{ path: '/', canonical: '/', title: h1, description: intro, h1, lead: intro, trail, sections: [], faqs: [], links: groups, cta, facts: 0, credit: null }}>{children}</GridView>;
}
