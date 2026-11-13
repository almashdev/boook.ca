import { PlacePage, placeMetadata } from '@/features/seo/PlacePage';

type Props = { params: Promise<{ type: string; place: string }> };
export const generateMetadata = async ({ params }: Props) => { const p = await params; return placeMetadata(p.type, 'monthly', p.place); };
export default async function Page({ params }: Props) { const p = await params; return <PlacePage type={p.type} length="monthly" place={p.place} />; }
