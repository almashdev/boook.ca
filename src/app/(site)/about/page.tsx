import Link from 'next/link';
import { ContentPage } from '@/features/site/pages/ContentPage';
import { meta } from '@/features/seo/meta';

export const metadata = meta({ title: 'About BOOOK: What You Can Book and Who We Are', path: '/about', description: 'BOOOK is one list for cars, boats, jet skis, small stays and chauffeurs. Our own stays are in Toronto and the GTA. How booking works and who we are.' });

export default function Page() {
  return (
    <ContentPage path="/about" title="About BOOOK" lead="BOOOK is one list for cars, boats, jet skis, small stays and chauffeurs.">
      <h2>For guests</h2>
      <p>Pick a stay for a few nights or a few months, tell us your dates and what you need, and a person on the team sends you one offer with every price shown before you pay. Cars are booked through CarmaCars.ca, and boats, jet skis, chauffeurs and more stays come from <Link href="/find">local businesses across Canada</Link>, who answer your request themselves. See <Link href="/book">what you can book</Link> or browse <Link href="/rentals">rentals by place</Link>.</p>
      <h2>How a stay works</h2>
      <ul>
        <li>You send a request with your dates and guests. We reply with an offer, or a question if something needs checking.</li>
        <li>You accept the offer, sign the short stay agreement online and pay by card. A refundable damage deposit is held on the card, not charged.</li>
        <li>You send a photo ID once; when it is approved, the address and the access details open in your account before check-in.</li>
        <li>After check-out the place is inspected and the deposit hold is released.</li>
      </ul>
      <h2>For owners</h2>
      <p>If you own a small stay in Toronto or the GTA, we look after the listing, the guests and the cleaning, and you see every stay and payout in your account. The fee depends on how many places you list: see <Link href="/owners">the page for owners</Link>. For a boat, a jet ski, a car or a chauffeur service, <Link href="/post-a-listing">post a listing for free</Link>.</p>
      <h2>Who we are</h2>
      <p>BOOOK is part of Almash Corp, a Toronto company. Questions? Read the <Link href="/faq">FAQ</Link> and the <Link href="/guide">guest guide</Link>, or <Link href="/contact">contact the team</Link>.</p>
    </ContentPage>
  );
}
