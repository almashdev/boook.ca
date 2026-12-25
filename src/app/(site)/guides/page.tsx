import Link from 'next/link';
import { ContentPage } from '@/features/site/pages/ContentPage';
import { meta } from '@/features/seo/meta';

export const metadata = meta({ title: 'BOOOK Guides for Guests, Owners and Partners', path: '/guides', description: 'Boat and jet ski licence rules, Toronto short-term rental rules, and step by step guides for guests, owners and referral partners.' });
const GUIDES: Array<[string, string, string]> = [
  ['/guides/boat-and-jet-ski-licence-ontario', 'Boat and jet ski licence rules in Ontario', 'The operator card, the rental boat safety checklist, and the age and horsepower limits. From Transport Canada.'],
  ['/guides/toronto-short-term-rental-rules', 'Toronto short-term rental rules', 'Registration, the 180-night limit, the accommodation tax and the fines. From the City of Toronto.'],
  ['/guide', 'Guest guide', 'Send a request, accept your offer, sign and pay, send your ID, check in, check out and get your deposit hold released.'],
  ['/owners/guide', 'Owner guide', 'List a property, sign the agreement, follow stays and read your statements and payouts.'],
  ['/partners/guide', 'Partner guide', 'Share your link, follow your referrals and get paid your commission.'],
];
export default function Page() {
  return (
    <ContentPage path="/guides" title="Guides" lead="The rules to know before you rent, and how each part of BOOOK works, step by step.">
      <ul className="list-none pl-0 space-y-6">{GUIDES.map(([href, name, text]) => <li key={href}><h2 className="!mt-0"><Link href={href}>{name}</Link></h2><p>{text}</p></li>)}</ul>
      <p>Also see <Link href="/how-it-works">how booking works</Link> and the <Link href="/faq">questions and answers</Link>.</p>
    </ContentPage>
  );
}
