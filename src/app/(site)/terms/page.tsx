import { breadcrumbs } from '@almash/kit/seo';
import TermsPage from '@/features/site/pages/TermsPage';
import { JsonLd } from '@/features/seo/JsonLd';
import { meta } from '@/features/seo/meta';
import { SITE } from '@/lib/site-seo';

export const metadata = meta({ title: 'Terms of Service for BOOOK', path: '/terms', description: 'The terms that apply when you use boook.ca, send a stay request or ask BOOOK to manage a property or a vehicle. Ontario law applies.' });

export default function Page() {
  return (<><JsonLd nodes={[breadcrumbs(SITE, [['Home', '/'], ['Terms']], '/terms')]} /><TermsPage /></>);
}
