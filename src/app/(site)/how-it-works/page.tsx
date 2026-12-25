import Link from 'next/link';
import { ContentPage } from '@/features/site/pages/ContentPage';
import { STAY_STEPS } from '@/features/site/booking-steps';
import { meta } from '@/features/seo/meta';

export const metadata = meta({ title: 'How Booking a Stay with BOOOK Works', path: '/how-it-works', description: 'Six steps from request to check-out: send a request, get an offer, sign and pay, send your ID, check in and stay, then review. Plain words, no surprises.' });

export default function Page() {
  return (
    <ContentPage path="/how-it-works" title="How booking a stay works" lead="Six steps from your first request to your review.">
      <ol className="list-decimal pl-6 space-y-4">{STAY_STEPS.map((s) => <li key={s.name}><strong className="text-foreground">{s.name}.</strong> {s.text}</li>)}</ol>
      <p>Read the <Link href="/guide">guest guide</Link> for each step in detail, the <Link href="/cancellation-policy">cancellation policy</Link> or the <Link href="/faq">questions and answers</Link>. Ready? <Link href="/book">Send a request</Link>.</p>
      <p>Own a place? See <Link href="/owners">how BOOOK manages it for you</Link>.</p>
    </ContentPage>
  );
}
