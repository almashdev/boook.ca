import type { Metadata } from 'next';
import { HubView } from '@/features/seo/GridPage';
import { meta } from '@/features/seo/meta';
import { HUBS, hubCta, hubGroups } from '@/lib/seo-grid/hubs';

const H = HUBS['car-models']!;
export const metadata: Metadata = meta({ title: H.h1.length < 20 ? `${H.h1}: A Plain Guide` : H.h1, path: '/car-models', description: H.intro.slice(0, 160) });
export default function Hub() { return <HubView h1={H.h1} intro={H.intro} trail={[['Home', '/'], [H.name]]} groups={hubGroups('car-models')} cta={hubCta('car-models')} />; }
