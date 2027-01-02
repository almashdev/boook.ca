import Link from 'next/link';
import { breadcrumbs, type Node } from '@almash/kit/seo';
import { JsonLd } from '@/features/seo/JsonLd';
import { SITE } from '@/lib/site-seo';
import { KindBar } from '@/features/site/KindBar';

/** A written page of boook.ca (about, FAQ, terms, guide): one heading, the copy, breadcrumbs and its JSON-LD. */
export function ContentPage({ path, title, lead, parent, nodes = [], heading = true, children }: { path: string; title: string; lead?: string; /** the page above this one */ parent?: [string, string]; nodes?: Array<Node | null>; heading?: boolean; children: React.ReactNode }) {
  return (
    <div className="pt-16">
      <JsonLd nodes={[breadcrumbs(SITE, [['Home', '/'], ...(parent ? [parent] : []), [title]], path), ...nodes]} />
      <section className="py-10 md:py-16 px-6 bg-background">
        <div className="container mx-auto max-w-3xl">
          <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground mb-6"><Link href="/" className="underline">Home</Link> / {parent ? <><Link href={parent[1]} className="underline">{parent[0]}</Link> / </> : null}<span aria-current="page">{title}</span></nav>
          {heading ? <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-foreground mb-6">{title}</h1> : null}
          {lead ? <p className="text-lg text-muted-foreground mb-10">{lead}</p> : null}
          <div className="text-foreground space-y-4 leading-relaxed [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:mt-10 [&_h2]:mb-3 [&_p]:text-muted-foreground [&_li]:text-muted-foreground [&_ul]:list-disc [&_ul]:pl-6 [&_a]:underline">{children}</div>
          <KindBar className="mt-12" />
        </div>
      </section>
    </div>
  );
}
