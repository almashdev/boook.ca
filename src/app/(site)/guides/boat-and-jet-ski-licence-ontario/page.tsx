import Link from 'next/link';
import { faq } from '@almash/kit/seo';
import { ContentPage } from '@/features/site/pages/ContentPage';
import { Sources } from '@/features/site/pages/Sources';
import { meta } from '@/features/seo/meta';

const PATH = '/guides/boat-and-jet-ski-licence-ontario';
export const metadata = meta({ title: 'Boat and Jet Ski Licence Rules in Ontario', path: PATH, description: 'Who may drive a rented boat or jet ski in Ontario: the operator card, the rental boat safety checklist, and the age and horsepower limits, with sources.' });
// Every rule is Transport Canada's, read on the day at the foot of the page. Change the day only after reading them again.
const QA = [
  { question: 'Do I need a licence to rent a boat in Ontario?', answer: 'You need proof of competency on board to drive any pleasure boat with a motor. The Pleasure Craft Operator Card is one kind of proof. When you rent from a rental company, a completed Rental Boat Safety Checklist is also accepted, for that rental only.' },
  { question: 'How old do I have to be to drive a jet ski?', answer: '16. A person under 16 may not drive a personal watercraft, even with an adult on it or beside it.' },
  { question: 'Does the operator card run out?', answer: 'No. A Pleasure Craft Operator Card is good for life.' },
  { question: 'Can the rental checklist be used when a private person rents me their boat?', answer: 'No. Transport Canada says it cannot be used for a private rental between two people. The person who drives needs an operator card or another accepted proof.' },
  { question: 'I live outside Canada. What do I need?', answer: 'For a rented boat: an operator card or a like document that meets the rules where you live, a Canadian operator card, or the rental checklist completed with the rental company. Carry it on board.' }
];
export default function LicenceGuide() {
  return (
    <ContentPage path={PATH} title="Boat and jet ski licence rules in Ontario" lead="Who may drive a boat or a jet ski you rent, what to carry, and the age and power limits. These are Canada's federal rules, so they are the same on every lake in Ontario." nodes={[faq(QA)]}>
      <h2>What you must carry</h2>
      <p>Anyone who drives a pleasure boat with a motor must have proof of competency on board. That covers a small fishing boat, a pontoon and a jet ski. Any one of these is proof:</p>
      <ul>
        <li><strong>A Pleasure Craft Operator Card</strong>, which is good for life. You get it by passing a test from a course provider that Transport Canada accredits. Each provider sets its own price.</li>
        <li><strong>A completed Rental Boat Safety Checklist</strong>, for the length of that rental only.</li>
        <li><strong>A certificate from a Canadian boating safety course finished before April 1, 1999.</strong></li>
        <li><strong>A professional marine certificate</strong> on Transport Canada&apos;s list.</li>
      </ul>
      <h2>The rental boat safety checklist</h2>
      <p>With no operator card you can still rent from a rental company. Before you leave, the company goes through the checklist with you and explains each item. You and the rental agent both sign it, and it stays on board for the whole rental.</p>
      <p>It works only for a boat from a rental company. It cannot be used for a private rental between two people. If a person rents you their own boat, whoever drives needs an operator card or another proof from the list above.</p>
      <h2>Age and horsepower</h2>
      <div className="overflow-x-auto"><table className="w-full text-sm border border-border [&_td]:p-3 [&_th]:p-3 [&_th]:text-left [&_tr]:border-t [&_tr]:border-border">
        <thead><tr><th scope="col">Age</th><th scope="col">Alone in the boat, or with nobody 16 or older in charge</th></tr></thead>
        <tbody>
          <tr><td>Under 12</td><td>Up to 10 horsepower (7.5 kW)</td></tr>
          <tr><td>12 to 15</td><td>Up to 40 horsepower (30 kW)</td></tr>
          <tr><td>16 or older</td><td>No power limit</td></tr>
          <tr><td>Jet ski, any power</td><td>16 or older only</td></tr>
        </tbody></table></div>
      <p>A person under 16 may drive a stronger boat, never a jet ski, when someone 16 or older is in the boat and directly supervises them. The young driver and the supervisor each need proof of competency. The rental company may set a higher age than the law, so ask before you book.</p>
      <h2>On a jet ski</h2>
      <ul>
        <li>Wear a lifejacket or a personal flotation device approved in Canada. An inflatable one is not allowed on a jet ski.</li>
        <li>Attach the engine shut-off cord to yourself before you start.</li>
        <li>Carry your proof of competency, as on any boat with a motor.</li>
      </ul>
      <h2>Questions people ask</h2>
      {QA.map((q) => <section key={q.question}><h3 className="font-semibold text-foreground mt-4">{q.question}</h3><p>{q.answer}</p></section>)}
      <h2>Find one to rent</h2>
      <p>See <Link href="/find/boats">boat rentals</Link> and <Link href="/find/jet-skis">jet ski rentals</Link> from local companies, or read about <Link href="/boats">the kinds of boats</Link>. Do you rent out your own? <Link href="/post-a-listing">Post it for free</Link>.</p>
      <Sources checked="December 25, 2026" limit="This is a plain summary, not legal advice. The pages below are the rule." links={[
        ['Transport Canada: Pleasure Craft Operator Card', 'https://tc.canada.ca/en/marine-transportation/preparing-operate-your-vessel/pleasure-craft-operator-card-pcoc'],
        ['Transport Canada: rental boats', 'https://tc.canada.ca/en/marine-transportation/marine-safety/boating-safety/rental-boats'],
        ['Transport Canada: visitor information', 'https://tc.canada.ca/en/marine-transportation/preparing-operate-your-vessel/visitor-information'],
        ['Transport Canada: Safe Boating Guide 2026 (PDF)', 'https://tc.canada.ca/sites/default/files/2026-10/tp-511-boating-guide-2026-en-acc.pdf'],
        ['Transport Canada: rental checklist for personal watercraft (PDF)', 'https://tc.canada.ca/sites/default/files/migrated/eng_checklist_pwc_final.pdf'],
        ['Justice Canada: regulations SOR/2008-120', 'https://laws-lois.justice.gc.ca/eng/regulations/sor-2008-120/FullText.html']]} />
    </ContentPage>
  );
}
