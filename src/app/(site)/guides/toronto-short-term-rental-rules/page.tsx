import Link from 'next/link';
import { faq } from '@almash/kit/seo';
import { ContentPage } from '@/features/site/pages/ContentPage';
import { Sources } from '@/features/site/pages/Sources';
import { meta } from '@/features/seo/meta';

const PATH = '/guides/toronto-short-term-rental-rules';
export const metadata = meta({ title: 'Toronto Short-Term Rental Rules for Hosts', path: PATH, description: 'Renting your home in Toronto for less than 28 days: registration and its fee, the 180-night limit, the 6% accommodation tax, records and fines, with sources.' });
// Every rule is the City of Toronto's, read on the day at the foot of the page. Change the day only after reading them again.
const QA = [
  { question: 'Can I rent out a second property for short stays?', answer: 'Not in the City of Toronto. A short-term rental must be your principal residence, the home where you live, and you can have only one.' },
  { question: 'How many nights a year can I rent?', answer: 'An entire home: up to 180 nights in a calendar year. Up to three bedrooms in the home you live in: no night limit.' },
  { question: 'What does it cost to register?', answer: '$390 in 2026, not refundable, and the same each year to renew.' },
  { question: 'Is a stay of 28 days or more a short-term rental?', answer: 'No. The rules on this page are for stays of less than 28 days in a row.' },
  { question: 'Can a tenant host?', answer: 'Yes, in the home where the tenant lives. The City does not ask for the landlord\'s consent, but it says to get it in writing and to check the lease.' }
];
export default function TorontoRulesGuide() {
  return (
    <ContentPage path={PATH} title="Toronto short-term rental rules" lead="What the City of Toronto asks of anyone who rents out a home for less than 28 days in a row. Other cities in the GTA have their own rules." nodes={[faq(QA)]}>
      <h2>Who may host</h2>
      <ul>
        <li>You are 18 or older and you live in the home. It is your principal residence, and you can have only one.</li>
        <li>You register with the City before you rent. Each home has one registration.</li>
        <li>In a condo, check the building&apos;s bylaws first. They can stop short-term rentals.</li>
      </ul>
      <h2>Whole home or rooms</h2>
      <div className="overflow-x-auto"><table className="w-full text-sm border border-border [&_td]:p-3 [&_th]:p-3 [&_th]:text-left [&_tr]:border-t [&_tr]:border-border">
        <thead><tr><th scope="col">What you rent</th><th scope="col">Limit</th></tr></thead>
        <tbody><tr><td>The entire home</td><td>180 nights in a calendar year</td></tr><tr><td>Up to three bedrooms in it</td><td>No night limit</td></tr></tbody></table></div>
      <p>You pick one of the two when you register. You can change it only when you renew. If you rent rooms, you may advertise at most one fewer than the bedrooms the home has.</p>
      <h2>Registration</h2>
      <ul>
        <li>The fee is $390 in 2026 and is not refundable. You renew every year.</li>
        <li>You can renew up to 30 days early. A registration that is 90 days late is cancelled.</li>
        <li>Your registration number must be on every advertisement and listing.</li>
      </ul>
      <h2>Tax and records</h2>
      <ul>
        <li>The Municipal Accommodation Tax is 6% on stays of less than 28 days. You collect it from the guest and pay the City within 30 days of the end of each quarter. You report even for a quarter with no stays.</li>
        <li>Keep the records of each stay for three years. When the City asks for them, you have 30 days to send them.</li>
      </ul>
      <h2>In the home</h2>
      <ul>
        <li>Give each guest the contact of a person who can be reached 24 hours a day in an emergency.</li>
        <li>Post the emergency information and a drawing of the way out.</li>
        <li>The City inspects short-term rentals.</li>
      </ul>
      <h2>Fines</h2>
      <p>The City lists fines of $1,000 for renting with no registration, for renting a home that is not your principal residence, or for a listing with no registration number. It lists $700 for going over 180 nights. A court can order far more.</p>
      <h2>Questions hosts ask</h2>
      {QA.map((q) => <section key={q.question}><h3 className="font-semibold text-foreground mt-4">{q.question}</h3><p>{q.answer}</p></section>)}
      <h2>Stays of 28 days or more</h2>
      <p>A longer stay is outside these rules. See <Link href="/rentals">rentals by place and by the month</Link>, or <Link href="/list-your-property">list your small stay with us</Link>.</p>
      <Sources checked="December 25, 2026" limit="This is a plain summary, not legal advice. The City's pages are the rule. Questions: 416-395-6600 or ShortTermRentals@toronto.ca." links={[
        ['City of Toronto: short-term rental operators and hosts', 'https://www.toronto.ca/community-people/housing-shelter/rental-housing-rights-information/short-term-rentals/short-term-rental-operators-hosts/'],
        ['City of Toronto: Municipal Accommodation Tax rates', 'https://www.toronto.ca/services-payments/property-taxes-utilities/municipal-accommodation-tax/rates-and-exemptions/']]} />
    </ContentPage>
  );
}
