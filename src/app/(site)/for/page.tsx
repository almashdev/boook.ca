import { HubView } from '@/features/seo/GridPage';
import { HUBS, hubCta, hubGroups } from '@/lib/seo-grid/hubs';
import { hubMeta } from '@/lib/seo-grid/routes';

const H = HUBS['for']!;
export const metadata = hubMeta('for');
export default function Hub() { return <HubView h1={H.h1} intro={H.intro} trail={[['Home', '/'], [H.name]]} groups={hubGroups('for')} cta={hubCta('for')} />; }
