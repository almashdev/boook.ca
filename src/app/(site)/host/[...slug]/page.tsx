import type { Metadata } from 'next';
import { GridView } from '@/features/seo/GridPage';
import { HostAsks } from '@/features/supply/HostAsks';
import { hostKind } from '@/lib/grid-facts';
import { placeOf } from '@/lib/seo-grid/places';
import { metaFor, pageFor } from '@/lib/seo-grid/routes';

// REQ-071: /host/<...> pages are built on demand from src/lib/seo-grid; an unknown combination answers 404.
type Props = { params: Promise<{ slug: string[] }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> { return metaFor('host', (await params).slug); }
export default async function Page({ params }: Props) { 
  const { page } = pageFor('host', (await params).slug), kind = hostKind(page.path);
  return <GridView page={page}>{kind && <HostAsks kind={kind} place={placeOf(page.path)} />}</GridView>;
}
