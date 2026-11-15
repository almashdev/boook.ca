import Link from 'next/link';
import { ContentPage } from '@/features/site/pages/ContentPage';
import { meta } from '@/features/seo/meta';

export const metadata = meta({ title: 'Terms of Service for BOOOK', path: '/terms', description: 'The terms that apply when you use boook.ca, send a stay request or ask BOOOK to manage a property or a vehicle. Ontario law applies.' });

export default function Page() {
  return (
    <ContentPage path="/terms" title="Terms of service" lead="Last updated November 15, 2026. These terms apply when you use boook.ca, book a stay or a rental, or ask BOOOK to manage a property or a vehicle.">
      <h2>1. Who we are</h2>
      <p>BOOOK (boook.ca) is run by Almash Corp, Toronto, Ontario, Canada. &ldquo;We&rdquo; means BOOOK; &ldquo;you&rdquo; means the guest, the owner or the visitor using the site.</p>
      <h2>2. Requests and offers</h2>
      <p>A request is an ask, not a booking. We reply with an offer that lists the dates, every price, the taxes, the deposit hold and the cancellation terms, and the date it expires. Prices are in Canadian dollars.</p>
      <h2>3. Booking a stay</h2>
      <p>A stay is booked when you accept the offer, sign the stay agreement online and pay. The stay agreement, with the house rules of the place, is part of these terms; where they differ, the agreement applies to that stay. The guest who books must be 18 or older and stays during the booking.</p>
      <h2>4. Deposit hold</h2>
      <p>A refundable damage deposit is held on your card before check-in; it is a hold, not a charge. After check-out the place is inspected. Damage, missing items or extra cleaning beyond normal use may be charged from the hold, and we email you what was found and the amount kept. The rest of the hold is released.</p>
      <h2>5. Photo ID and access</h2>
      <p>You send a photo ID before check-in so we know who is staying. The address and the access details open once it is approved. ID photos are deleted after the stay unless a charge is still open. We may cancel a stay with a full refund if ID is not provided or cannot be approved.</p>
      <h2>6. During the stay</h2>
      <p>Keep to the number of guests booked and the house rules. No parties or events unless the offer says so. Check out by the time shown; staying past it without our agreement adds the late check-out fee shown in your agreement.</p>
      <h2>7. Cancellations and refunds</h2>
      <p>The refund when you cancel depends on how many days before check-in you cancel, as written in your offer and stay agreement. If we have to cancel, you get a full refund of what you paid. Refunds go back to the card you used.</p>
      <h2>8. Vehicles, boats and experiences</h2>
      <p>Vehicles, boats, clubs and events added to a trip may come with their own agreement from the provider, shown before you pay. Driving needs a valid licence and the age the provider sets.</p>
      <h2>9. Owners</h2>
      <p>Management of a property or a vehicle is covered by the owner agreement you sign with us, which sets the fee, the payouts and each side&rsquo;s duties. These terms cover your use of the site and the owner account.</p>
      <h2>10. Responsibility</h2>
      <p>We describe every listing as accurately as we can and fix what goes wrong as fast as we can. To the extent the law allows, our responsibility for a booking is limited to the amount paid for it, and we are not responsible for indirect losses. Nothing here limits rights you have under Ontario consumer protection law.</p>
      <h2>11. Disagreements and law</h2>
      <p>Tell us first and we will try to settle it quickly. These terms are governed by the laws of Ontario and the federal laws of Canada that apply there.</p>
      <h2>12. Changes</h2>
      <p>We may update these terms; the version in force when you book applies to that booking. See also the <Link href="/privacy">privacy policy</Link>, or <Link href="/contact">contact us</Link> with a question.</p>
    </ContentPage>
  );
}
