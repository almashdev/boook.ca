import type { Metadata } from 'next';
import { GridView } from '@/features/seo/GridPage';
import { metaFor, pageFor } from '@/lib/seo-grid/routes';

// REQ-071: /tickets/<...> pages are built on demand from src/lib/seo-grid; an unknown combination answers 404.
type Props = { params: Promise<{ slug: string[] }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> { return metaFor('tickets', (await params).slug); }
export default async function Page({ params }: Props) { return <GridView page={pageFor('tickets', (await params).slug).page} />; }
