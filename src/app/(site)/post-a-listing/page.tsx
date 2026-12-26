import Link from 'next/link';
import { faq } from '@almash/kit/seo';
import { ContentPage } from '@/features/site/pages/ContentPage';
import { JoinForm } from '@/features/supply/forms';
import { meta } from '@/features/seo/meta';

export const metadata = meta({ title: 'Post Your Stay, Boat, Jet Ski or Car for Free', path: '/post-a-listing',
  description: 'Rent out a cottage, a boat, a jet ski, a car or your chauffeur service. Posting is free, you set the price and the calendar, and you answer each request.' });
const QA = [
  { question: 'What can I post?', answer: 'Small stays such as a cottage, a motel or an inn, boats, jet skis, chauffeur services and cars.' },
  { question: 'What does it cost?', answer: 'Posting is free, and so is every request you get. After you say yes, our team arranges the booking and the payment with both sides.' },
  { question: 'How do requests work?', answer: 'You get an email for each request and answer yes or no in your account. You see the dates and what they need, never their name, phone or email. After you say yes, our team arranges the booking. If you do not answer within a day, we ask a similar listing nearby.' },
  { question: 'What happens with a car?', answer: 'Cars on this site are rented through our partner CarmaCars.ca. You post the car here, you agree that we send it to them, and their team contacts you to approve it.' },
  { question: 'Where is my listing shown?', answer: 'On boook.ca and on ajar.rent. It stays one listing with one calendar, so the same day cannot be booked twice.' }
];
export default function PostPage() {
  return (
    <ContentPage path="/post-a-listing" title="Post your listing for free" lead="Rent out a stay, a boat, a jet ski, a car or your chauffeur service. You set the price and the calendar." nodes={[faq(QA)]}>
      <JoinForm />
      <p>Do you already have an account? <Link href="/account/listings/new">Sign in and add a listing</Link>. Do you own a small stay in Toronto or the GTA and want us to look after it? <Link href="/list-your-property">List it with us</Link>. Before you rent out a boat or a jet ski, read <Link href="/guides/boat-and-jet-ski-licence-ontario">who may drive one in Ontario</Link>.</p>
      {QA.map((q) => <div key={q.question}><h2>{q.question}</h2><p>{q.answer}</p></div>)}
    </ContentPage>
  );
}
