import type { Metadata } from 'next';
import Link from 'next/link';
import { GridView } from '@/features/seo/GridPage';
import { LocalNear } from '@/features/supply/LocalNear';
import { placeOf } from '@/lib/seo-grid/places';
import { metaFor, pageFor } from '@/lib/seo-grid/routes';
import { twinNow } from '@/server/one-page';

// REQ-071: /stays/<...> pages are built on demand from src/lib/seo-grid; an unknown combination answers 404.
type Props = { params: Promise<{ slug: string[] }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> { return metaFor('stays', (await params).slug); }
export default async function Page({ params }: Props) {
  const { page } = pageFor('stays', (await params).slug), place = placeOf(page.path), twin = await twinNow(page.canonical);
  return (
    <GridView page={page}>
      {twin && <p className="mb-10 text-lg"><Link href={twin} className="underline font-medium">{`Our own places in ${place?.name}, with prices and available nights`}</Link></p>}
      <LocalNear kinds={['stay']} place={place} size={6} />
    </GridView>
  );
}
