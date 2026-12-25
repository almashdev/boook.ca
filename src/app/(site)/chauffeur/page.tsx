import type { Metadata } from 'next';
import { HubView } from '@/features/seo/GridPage';
import { meta } from '@/features/seo/meta';
import { LocalNear } from '@/features/supply/LocalNear';
import { HUBS, hubCta, hubGroups } from '@/lib/seo-grid/hubs';

const H = HUBS['chauffeur']!;
export const dynamic = 'force-dynamic';   // the businesses come from the database
export const metadata: Metadata = meta({ title: H.h1.length < 20 ? `${H.h1}: A Plain Guide` : H.h1, path: '/chauffeur', description: H.intro.slice(0, 160) });
export default function Hub() { return <HubView h1={H.h1} intro={H.intro} trail={[['Home', '/'], [H.name]]} groups={hubGroups('chauffeur')} cta={hubCta('chauffeur')}><LocalNear kinds={['chauffeur']} /></HubView>; }
