import { HubView } from '@/features/seo/GridPage';
import { HUBS, hubCta, hubGroups } from '@/lib/seo-grid/hubs';
import { hubMeta } from '@/lib/seo-grid/routes';

const H = HUBS['car-models']!;
export const metadata = hubMeta('car-models');
export default function Hub() { return <HubView h1={H.h1} intro={H.intro} trail={[['Home', '/'], [H.name]]} groups={hubGroups('car-models')} cta={hubCta('car-models')} />; }
