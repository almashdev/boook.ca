import Link from 'next/link';
import { ContentPage } from '@/features/site/pages/ContentPage';
import { meta } from '@/features/seo/meta';

const STEPS: Array<{ name: string; text: string }> = [
  { name: 'Send a request', text: 'Choose a place, your dates and the number of guests. A request is an ask, not a booking, and it costs nothing.' },
  { name: 'Get your offer', text: 'A person on the team replies with an offer that lists the dates, every price, the taxes, the deposit hold and the cancellation terms.' },
  { name: 'Sign and pay', text: 'Accept the offer, sign the stay agreement on your phone and pay by card. The deposit is held on your card, not charged.' },
  { name: 'Send your photo ID', text: 'Upload your ID once from your account. After a team member approves it, the address and the way in open in your account.' },
  { name: 'Check in and stay', text: 'Follow the check-in steps in your account. Message the team from your stay page if anything is wrong.' },
  { name: 'Check out and review', text: 'After check-out the place is checked and the deposit hold is released. Then you can leave a review.' },
];
export const metadata = meta({ title: 'How Booking a Stay with BOOOK Works', path: '/how-it-works', description: 'Six steps from request to check-out: send a request, get an offer, sign and pay, send your ID, check in and stay, then review. Plain words, no surprises.' });

export default function Page() {
  return (
    <ContentPage path="/how-it-works" title="How booking a stay works" lead="Six steps from your first request to your review.">
      <ol className="list-decimal pl-6 space-y-4">{STEPS.map((s) => <li key={s.name}><strong className="text-foreground">{s.name}.</strong> {s.text}</li>)}</ol>
      <p>Read the <Link href="/guide">guest guide</Link> for each step in detail, the <Link href="/cancellation-policy">cancellation policy</Link> or the <Link href="/faq">questions and answers</Link>. Ready? <Link href="/book">Send a request</Link>.</p>
      <p>Own a place? See <Link href="/owners">how BOOOK manages it for you</Link>.</p>
    </ContentPage>
  );
}
