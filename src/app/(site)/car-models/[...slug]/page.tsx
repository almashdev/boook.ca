import type { Metadata } from 'next';
import { GridView } from '@/features/seo/GridPage';
import { metaFor, pageFor } from '@/lib/seo-grid/routes';

// REQ-071: /car-models/<...> pages are built on demand from src/lib/seo-grid; an unknown combination answers 404.
type Props = { params: Promise<{ slug: string[] }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> { return metaFor('car-models', (await params).slug); }
export default async function Page({ params }: Props) { return <GridView page={pageFor('car-models', (await params).slug).page} />; }
