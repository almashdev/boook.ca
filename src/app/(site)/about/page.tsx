import Link from 'next/link';
import { ContentPage } from '@/features/site/pages/ContentPage';
import { meta } from '@/features/seo/meta';

export const metadata = meta({ title: 'About BOOOK, Stays and Rentals in Toronto', path: '/about', description: 'BOOOK books short-term and monthly stays in Toronto and the GTA, with vehicles, boats and experiences to add, and manages listings for owners.' });

export default function Page() {
  return (
    <ContentPage path="/about" title="About BOOOK" lead="BOOOK is where a stay in Toronto and the GTA comes together: the place, the car, the boat and the plans, booked with one team.">
      <h2>For guests</h2>
      <p>Pick a stay for a few nights or a few months, tell us your dates and what you need, and a person on the team sends you one offer with every price shown before you pay. Add a vehicle, a boat, a club night or an event to the same trip. See <Link href="/book">what you can book</Link> or browse <Link href="/rentals">rentals by place</Link>.</p>
      <h2>How a stay works</h2>
      <ul>
        <li>You send a request with your dates and guests. We reply with an offer, or a question if something needs checking.</li>
        <li>You accept the offer, sign the short stay agreement online and pay by card. A refundable damage deposit is held on the card, not charged.</li>
        <li>You send a photo ID once; when it is approved, the address and the access details open in your account before check-in.</li>
        <li>After check-out the place is inspected and the deposit hold is released.</li>
      </ul>
      <h2>For owners</h2>
      <p>Property and vehicle owners hand BOOOK the listing, the pricing, the guests, the cleaning and the upkeep, and see every stay and payout in their account. The fee depends on how many listings you have. Read about <Link href="/owners">management for owners</Link>.</p>
      <h2>Who we are</h2>
      <p>BOOOK is part of Almash Corp, a Toronto company. Questions? Read the <Link href="/faq">FAQ</Link> and the <Link href="/guide">guest guide</Link>, or <Link href="/contact">contact the team</Link>.</p>
    </ContentPage>
  );
}
