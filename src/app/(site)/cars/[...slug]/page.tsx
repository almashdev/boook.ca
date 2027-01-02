import type { Metadata } from 'next';
import { CarsNow } from '@/features/site/CarsNow';
import { GridView } from '@/features/seo/GridPage';
import { metaFor, pageFor } from '@/lib/seo-grid/routes';

// REQ-071: /cars/<...> pages are built on demand from src/lib/seo-grid; an unknown combination answers 404.
type Props = { params: Promise<{ slug: string[] }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> { return metaFor('cars', (await params).slug); }
export default async function Page({ params }: Props) { 
  const { page } = pageFor('cars', (await params).slug);
  return <GridView page={page}><CarsNow path={page.path} /></GridView>;
}
