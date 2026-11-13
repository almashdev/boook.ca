import { breadcrumbs } from '@almash/kit/seo';
import OwnersPage from '@/features/site/pages/OwnersPage';
import { JsonLd } from '@/features/seo/JsonLd';
import { meta } from '@/features/seo/meta';
import { SITE } from '@/lib/site-seo';

export const metadata = meta({ title: 'Rental Management for Owners', path: '/owners', description: 'Full-service management for property and vehicle owners: listing, pricing, guests, cleaning and maintenance. See the fee by number of listings.' });

export default function Page() {
  return (<><JsonLd nodes={[breadcrumbs(SITE, [['Home', '/'], ['Owners']], '/owners')]} /><OwnersPage /></>);
}
