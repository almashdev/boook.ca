import { breadcrumbs } from '@almash/kit/seo';
import ContactPage from '@/features/site/pages/ContactPage';
import { JsonLd } from '@/features/seo/JsonLd';
import { meta } from '@/features/seo/meta';
import { SITE } from '@/lib/site-seo';

export const metadata = meta({ title: 'Contact BOOOK and About Us', path: '/contact', description: 'Write to BOOOK about a stay, a property or a vehicle you own, or an investment. A person on our team reads every message and replies by email.' });

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams, one = (k: string) => (typeof q[k] === 'string' ? q[k] : undefined);
  return (<><JsonLd nodes={[breadcrumbs(SITE, [['Home', '/'], ['Contact']], '/contact')]} /><ContactPage prefill={{ role: one('role'), city: one('city'), message: one('message') }} /></>);
}
