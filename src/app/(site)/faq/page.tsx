import Link from 'next/link';
import { faq } from '@almash/kit/seo';
import { ContentPage } from '@/features/site/pages/ContentPage';
import { FAQ } from '@/features/site/faq';
import { faqId } from '@/features/search/items';
import { meta } from '@/features/seo/meta';

export const metadata = meta({ title: 'Questions About Booking a Stay', path: '/faq', description: 'How booking a stay with BOOOK works: offers, prices and taxes, the damage deposit, photo ID, cancellations, check-in times and adding a car or a boat.' });

export default function Page() {
  return (
    <ContentPage path="/faq" title="Questions and answers" lead="Booking, paying, the deposit, ID, cancelling and checking in, in plain words." nodes={[faq(FAQ)]}>
      {FAQ.map((q) => (<section key={q.question} id={faqId(q.question)} className="scroll-mt-24"><h2>{q.question}</h2><p>{q.answer}</p></section>))}
      <h2>Still have a question?</h2>
      <p>See our <Link href="/answers">answers about boats, stays and chauffeurs</Link>, read the <Link href="/guide">guest guide</Link> or <Link href="/contact">contact the team</Link>.</p>
    </ContentPage>
  );
}
