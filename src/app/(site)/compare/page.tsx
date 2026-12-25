import { HubView } from '@/features/seo/GridPage';
import { HUBS, hubCta, hubGroups } from '@/lib/seo-grid/hubs';
import { hubMeta } from '@/lib/seo-grid/routes';

const H = HUBS['compare']!;
export const metadata = hubMeta('compare');
export default function Hub() { return <HubView h1={H.h1} intro={H.intro} trail={[['Home', '/'], [H.name]]} groups={hubGroups('compare')} cta={hubCta('compare')} />; }
