import { HubView } from '@/features/seo/GridPage';
import { LocalNear } from '@/features/supply/LocalNear';
import { HUBS, hubCta, hubGroups } from '@/lib/seo-grid/hubs';
import { hubMeta } from '@/lib/seo-grid/routes';

const H = HUBS['stays']!;
export const dynamic = 'force-dynamic';   // the businesses come from the database
export const metadata = hubMeta('stays');
export default function Hub() { return <HubView h1={H.h1} intro={H.intro} trail={[['Home', '/'], [H.name]]} groups={hubGroups('stays')} cta={hubCta('stays')}><LocalNear kinds={['stay']} /></HubView>; }
