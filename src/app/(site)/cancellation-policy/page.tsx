import Link from 'next/link';
import { ContentPage } from '@/features/site/pages/ContentPage';
import { meta } from '@/features/seo/meta';
import { settings } from '@/server/public';

export const dynamic = 'force-dynamic';
export const metadata = meta({ title: 'Cancellation Policy for BOOOK Stays', path: '/cancellation-policy', description: 'How refunds work when you cancel a BOOOK stay: the rule in your offer, what happens if we cancel, how to ask, and when the money returns to your card.' });

export default async function Page() {
  const s = await settings();
  return (
    <ContentPage path="/cancellation-policy" title="Cancellation policy" lead="What you get back if a stay is cancelled, in plain words.">
      <h2>If you cancel</h2>
      <p>{s.cancellation_rule ?? 'The refund depends on how many days before check-in you cancel.'} The exact terms for your stay are written in your offer and in your stay agreement, and you see them before you pay.</p>
      <h2>If we cancel</h2>
      <p>If we have to cancel, you get a full refund of everything you paid.</p>
      <h2>How to cancel</h2>
      <p>Open your stay in your <Link href="/account">account</Link> and ask to cancel. A person on the team confirms the refund by email. Refunds go back to the card you used.</p>
      <h2>The deposit</h2>
      <p>The damage deposit is a hold on your card, not a charge. It is released after check-out once the place has been checked. {s.deposit_rule ?? ''}</p>
      <p>Questions? Read the <Link href="/faq">questions and answers</Link> or <Link href="/contact">contact the team</Link>.</p>
    </ContentPage>
  );
}
