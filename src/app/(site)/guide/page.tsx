import '@almash/kit/learn/learn.css';
import { notFound } from 'next/navigation';
import { GuideBook } from '@almash/kit/learn/ui';
import { ContentPage } from '@/features/site/pages/ContentPage';
import { learn } from '@/features/learn/server';
import { meta } from '@/features/seo/meta';

export const dynamic = 'force-dynamic';
export const metadata = meta({ title: 'Guest Guide to Booking with BOOOK', path: '/guide', description: 'Step by step for guests: send a request, accept your offer, sign and pay, send your ID, check in, check out and get your deposit hold released.' });

export default async function Page() {
  const g = await learn.publicGuide('guest').catch(() => null);
  if (!g) notFound();
  return (<ContentPage path="/guide" title="Guest guide" heading={false}><GuideBook guides={[g]} portal={g.portal} base="/guide" /></ContentPage>);
}
