import { breadcrumbs } from '@almash/kit/seo';
import PrivacyPage from '@/features/site/pages/PrivacyPage';
import { JsonLd } from '@/features/seo/JsonLd';
import { meta } from '@/features/seo/meta';
import { SITE } from '@/lib/site-seo';

export const metadata = meta({ title: 'Privacy Policy for BOOOK', path: '/privacy', description: 'What BOOOK collects when you use boook.ca or send a request, how it is used and kept, and how to ask for a copy or have it removed.' });

export default function Page() {
  return (<><JsonLd nodes={[breadcrumbs(SITE, [['Home', '/'], ['Privacy']], '/privacy')]} /><PrivacyPage /></>);
}
