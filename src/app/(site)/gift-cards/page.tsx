import { notFound } from 'next/navigation';
import { ContentPage } from '@/features/site/pages/ContentPage';
import { GiftForm } from '@/features/site/GiftForm';
import { meta } from '@/features/seo/meta';
import { GIFT } from '@/lib/invoice';
import { giftTerms } from '@/server/invoices';
import { torontoToday } from '@/lib/toronto-day';

export const metadata = meta({ title: 'BOOOK Gift Cards for a Stay', path: '/gift-cards', description: 'Give a stay with a BOOOK gift card. Order it here, pay by Interac e-Transfer, and we email the code to you or to the person it is for.' });
export const dynamic = 'force-dynamic';

// Gift cards (0280). The page is there only while an Admin has them for sale.
export default async function GiftCards() {
  const t = await giftTerms();
  if (!t.on) notFound();
  return (
    <ContentPage path="/gift-cards" title={GIFT.title} lead={GIFT.lead}>
      <h2>How it works</h2>
      <ol className="list-decimal pl-6 space-y-2">{GIFT.steps.map(([k, v]) => <li key={k}><strong className="text-foreground">{k}.</strong> {v}</li>)}</ol>
      <h2>Order a gift card</h2>
      <GiftForm amount={GIFT.amount(t)} min={t.min_cents / 100} max={t.max_cents / 100} today={torontoToday()} />
    </ContentPage>
  );
}
