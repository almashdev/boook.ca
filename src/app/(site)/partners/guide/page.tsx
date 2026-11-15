import '@almash/kit/learn/learn.css';
import { notFound } from 'next/navigation';
import { GuideBook } from '@almash/kit/learn/ui';
import { ContentPage } from '@/features/site/pages/ContentPage';
import { learn } from '@/features/learn/server';
import { meta } from '@/features/seo/meta';

export const dynamic = 'force-dynamic';
export const metadata = meta({ title: 'Referral Partner Guide for BOOOK', path: '/partners/guide', description: 'How BOOOK referral partners work: your link, your private partner page, the agreement, commissions and payouts.' });

export default async function Page() {
  const g = await learn.publicGuide('partner').catch(() => null);
  if (!g) notFound();
  return (<ContentPage path="/partners/guide" title="Referral partner guide" heading={false}><GuideBook guides={[g]} portal={g.portal} base="/partners/guide" /></ContentPage>);
}
