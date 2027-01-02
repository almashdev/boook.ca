import Link from 'next/link';
import { faq, service } from '@almash/kit/seo';
import { ContentPage } from '@/features/site/pages/ContentPage';
import { ApplyForm } from '@/features/site/ApplyForm';
import { meta } from '@/features/seo/meta';
import { SITE } from '@/lib/site-seo';
import { settings } from '@/server/public';

export const metadata = meta({ title: 'List Your Property with BOOOK in Toronto', path: '/list-your-property', description: 'List a condo, basement apartment, cottage or house in Toronto and the GTA: pricing within your limits, guests, cleaning, monthly statements and payouts.' });
export const revalidate = 3600;

const QA = [
  { question: 'What does BOOOK do for an owner?', answer: 'We list the property, set the nightly price within your own lowest and highest price, answer guests, take bookings and payments, check guests in and out, clean between stays and look after the place during each stay.' },
  { question: 'How much is the management fee?', answer: 'A percent of the nightly revenue of each stay, after discounts. The percent depends on how many properties you list with us, and it is written in your agreement before you sign.' },
  { question: 'Who pays the taxes and the cleaning?', answer: 'Guests pay the accommodation taxes and the cleaning fee on top of the nightly price. Taxes go to the government; the cleaning fee pays the crew that turns the place over between stays.' },
  { question: 'When am I paid?', answer: 'Every month you get a statement of the stays that ended, the fee, any expenses and the amount for you. Our Finance team checks it before it is sent, and the amount is paid to your payout account a few days later.' },
  { question: 'Can I stay at my own place?', answer: 'Yes. Block your own nights in your owner account when they are available. Your own stays cost nothing and are not on your statement.' },
  { question: 'Can I take the property offline?', answer: 'Yes. Ask in your owner account. An Admin answers within one business day, and any stay already booked on those dates is moved to a similar place or cancelled with a full refund to the guest.' },
  { question: 'Is my address shown on the site?', answer: 'No. Guests see the area only. The exact address and the way in are sent only to a guest whose stay is signed and paid, shortly before check-in.' }
];

export default async function Page() {
  const s = await settings();
  const tiers = s.fee_tiers;
  return (
    <ContentPage path="/list-your-property" title="List your property with BOOOK" lead="For owners of small stays in Toronto and the GTA: a studio, condo, basement apartment, townhouse, cottage or house. You keep the say on price; we look after the guests and the place."
      nodes={[service(SITE, { name: 'Listing your small stay', path: '/list-your-property', serviceType: 'Vacation rental management', areaServed: ['Toronto', 'Mississauga', 'Brampton', 'Vaughan', 'Markham'], description: 'Listing, pricing, guests, cleaning, statements and payouts for property owners.' }), faq(QA)]}>
      <h2>How it works</h2>
      <ol className="list-decimal pl-6 space-y-2 text-muted-foreground">
        <li><strong>Apply.</strong> Tell us about the property below. A person on our owner team calls you.</li>
        <li><strong>Your owner account.</strong> We open it for you. Add the property starting with its address, then the rooms, a description and at least five real photos.</li>
        <li><strong>Sign the management agreement online.</strong> It shows the fee, your lowest and highest nightly price and how statements and payouts work.</li>
        <li><strong>We review and publish.</strong> Our team checks the details and photos, then the property goes live and guests can book.</li>
        <li><strong>Stays, statements and payouts.</strong> We email you about every stay. Each month you get a statement checked by our Finance team, and the money goes to your payout account.</li>
      </ol>
      <p>In the City of Toronto a stay of less than 28 days has rules of its own: read <Link href="/guides/toronto-short-term-rental-rules">Toronto&apos;s short-term rental rules</Link> before you apply. For a car, a boat, a jet ski or a chauffeur service, <Link href="/post-a-listing">post a listing</Link> instead.</p>
      <h2>What is included</h2>
      <ul>
        <li>A listing page on BOOOK and calendars kept in step with the listing sites you use.</li>
        <li>Nightly pricing within the limits you set, with weekly and monthly stay prices.</li>
        <li>Guest messages, a signed stay agreement with your house rules, a photo ID check and a refundable damage deposit hold for every stay.</li>
        <li>Cleaning and a checklist with photos after every check-out, and repairs reported to you with the receipt.</li>
        <li>An owner account with your stays, your share of each one, monthly statements, payouts, documents and updates.</li>
      </ul>
      <h2>The management fee</h2>
      {tiers.length > 0 ? (
        <table className="w-full max-w-md text-sm border border-border"><thead><tr><th scope="col" className="p-2 text-left">Properties with BOOOK</th><th scope="col" className="p-2 text-left">Fee on nightly revenue</th></tr></thead>
          <tbody>{tiers.map((t) => <tr key={t.from} className="border-t border-border"><td className="p-2">{t.to === null ? `${t.from} or more` : t.to === t.from ? String(t.from) : `${t.from} to ${t.to}`}</td><td className="p-2">{t.pct}%</td></tr>)}</tbody></table>
      ) : <p>The fee depends on how many properties you list with us. We tell you the exact percent on the call, and it is written in your agreement.</p>}
      <p>Work out what your place could earn with the <Link href="/owners#calculator">income calculator</Link>.</p>
      <h2>Questions owners ask</h2>
      {QA.map((q) => <section key={q.question}><h3 className="font-semibold text-foreground mt-4">{q.question}</h3><p>{q.answer}</p></section>)}
      <h2 id="apply">Apply to list your property</h2>
      <ApplyForm kind="owner" />
      <p>Already an owner? <Link href="/account/sign-in?next=/owner">Sign in to your owner account</Link> or read the <Link href="/owners/guide">owner guide</Link>. Know someone with a property? Our <Link href="/partners">referral partners</Link> earn when they introduce owners.</p>
    </ContentPage>
  );
}
