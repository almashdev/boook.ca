import { breadcrumbs } from '@almash/kit/seo';
import OwnersPage from '@/features/site/pages/OwnersPage';
import { JsonLd } from '@/features/seo/JsonLd';
import { meta } from '@/features/seo/meta';
import { SITE } from '@/lib/site-seo';
import { KindBar } from '@/features/site/KindBar';

export const metadata = meta({ title: 'List Your Small Stay: What We Do and Our Fee', path: '/owners', description: 'For owners of a condo, basement apartment, townhouse, cottage or house in Toronto and the GTA: what BOOOK does, the fee and an income calculator.' });

export default function Page() {
  return (<><JsonLd nodes={[breadcrumbs(SITE, [['Home', '/'], ['Owners']], '/owners')]} /><OwnersPage /><div className="px-6"><div className="container mx-auto max-w-5xl"><KindBar className="py-10" /></div></div></>);
}
