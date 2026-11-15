import Link from 'next/link';
import { faq } from '@almash/kit/seo';
import { ContentPage } from '@/features/site/pages/ContentPage';
import { ApplyForm } from '@/features/site/ApplyForm';
import { meta } from '@/features/seo/meta';
import { dollars } from '@/lib/money';
import { settings } from '@/server/public';

export const metadata = meta({ title: 'Referral Partners: Earn with BOOOK', path: '/partners', description: 'Agents, cleaners, concierges and hosts earn a commission when guests stay or owners list with BOOOK through their own referral link.' });
export const revalidate = 3600;

const QA = [
  { question: 'Who can be a partner?', answer: 'Real estate agents, cleaners, concierges, hosts and anyone who meets people looking for a place to stay in Toronto or owners with a place to rent.' },
  { question: 'How is a referral counted?', answer: 'When someone arrives through your own link and sends a request or an application within the days your agreement says, they are your referral. The first partner to refer a person keeps the referral.' },
  { question: 'When am I paid?', answer: 'A commission is earned when the referred guest checks out, or when the referred owner has a first property live. Our Finance team checks it and it is paid to the payout account you set up on your partner page.' },
  { question: 'Do I need an account?', answer: 'No. You get a private partner page link by email with your referral link, your referrals and what you have earned. You sign a short partner agreement there first.' }
];

export default async function Page() {
  const s = await settings() as Awaited<ReturnType<typeof settings>> & { partner_guest_pct?: number; partner_owner_bounty_cents?: number };
  return (
    <ContentPage path="/partners" title="Referral partners" lead="Introduce guests and property owners to BOOOK and earn a commission on what they book." nodes={[faq(QA)]}>
      <h2>How it works</h2>
      <ol className="list-decimal pl-6 space-y-2 text-muted-foreground">
        <li>Apply below. We reply by email.</li>
        <li>When you are approved you get your own link and a private partner page. Sign the short partner agreement there.</li>
        <li>Share your link. Guests book stays; owners apply to <Link href="/list-your-property">list their property</Link>.</li>
        <li>Your partner page shows every referral and commission. Approved commissions are paid to your payout account.</li>
      </ol>
      <h2>What you earn</h2>
      <p>{typeof s.partner_guest_pct === 'number' ? `${s.partner_guest_pct}% of the nightly revenue of each finished stay of a guest you referred` : 'A percent of the nightly revenue of each finished stay of a guest you referred'}, and {typeof s.partner_owner_bounty_cents === 'number' ? dollars(s.partner_owner_bounty_cents) : 'a set amount'} when an owner you referred has a first property go live. The exact terms are in your partner agreement. Nothing is earned on taxes, deposits or cancelled stays.</p>
      <h2>Questions partners ask</h2>
      {QA.map((q) => <section key={q.question}><h3 className="font-semibold text-foreground mt-4">{q.question}</h3><p>{q.answer}</p></section>)}
      <p>Read the <Link href="/partners/guide">partner guide</Link> for the details.</p>
      <h2 id="apply">Apply to be a partner</h2>
      <ApplyForm kind="partner" />
    </ContentPage>
  );
}
