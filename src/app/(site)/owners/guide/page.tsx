import '@almash/kit/learn/learn.css';
import { notFound } from 'next/navigation';
import { GuideBook } from '@almash/kit/learn/ui';
import { ContentPage } from '@/features/site/pages/ContentPage';
import { learn } from '@/features/learn/server';
import { meta } from '@/features/seo/meta';

export const dynamic = 'force-dynamic';
export const metadata = meta({ title: 'Owner Guide to Listing with BOOOK', path: '/owners/guide', description: 'Step by step for property owners: your account, adding a property, the agreement, going live, stays, statements and payouts.' });

export default async function Page() {
  const g = await learn.publicGuide('owner').catch(() => null);
  if (!g) notFound();
  return (<ContentPage path="/owners/guide" title="Owner guide" heading={false}><GuideBook guides={[g]} portal={g.portal} base="/owners/guide" /></ContentPage>);
}
