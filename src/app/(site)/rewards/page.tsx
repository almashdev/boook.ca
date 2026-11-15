import Link from 'next/link';
import { faq } from '@almash/kit/seo';
import { ContentPage } from '@/features/site/pages/ContentPage';
import { meta } from '@/features/seo/meta';
import { rpc } from '@/lib/db/repo';
import { dollars } from '@/lib/money';

export const metadata = meta({ title: 'BOOOK Rewards: Points on Every Stay', path: '/rewards', description: 'Earn points on every stay with BOOOK, turn them into money off your next stay, and reach Gold, Platinum and Black for birthday and holiday savings.' });
export const revalidate = 3600;

type Pub = { on: boolean; ladder: Array<{ name: string; min_points: number; perks: string[]; occasion_pct: number }>; ways: Array<{ label: string; points: number }>;
  rules: { points_per_dollar: number; cents_per_100: number; min_redeem: number; code_days: number; expire_months: number; black_credit_cents: number } };
const n = (v: number) => v.toLocaleString('en-CA');

export default async function Rewards() {
  const d = await rpc<Pub>('rewards_public', {}).catch(() => null);
  const r = d?.rules ?? { points_per_dollar: 1, cents_per_100: 100, min_redeem: 500, code_days: 90, expire_months: 12, black_credit_cents: 0 };
  const QA = [
    { question: 'How do I join BOOOK Rewards?', answer: 'You are a member from your first stay request. Points show in your account once a stay is complete.' },
    { question: 'What earns points?', answer: `Every dollar of the nights of a completed stay earns ${r.points_per_dollar} point, after discounts and refunds. Taxes, the cleaning fee and the damage deposit never earn points.` },
    { question: 'How do I use my points?', answer: `Turn ${n(r.min_redeem)} points or more into a code of your own in your account: 100 points are ${dollars(r.cents_per_100)}. Write the code in the message of your next stay request and it comes off the nights in your offer. A code lasts ${r.code_days} days; an unused one gives its points back.` },
    { question: 'Do points end?', answer: `Points end ${r.expire_months} months after your last stay or code. We email you a month before.` },
    { question: 'How are tiers worked out?', answer: 'By the points you earned in the last 12 months. Using points never lowers your tier.' }
  ];
  return (
    <ContentPage path="/rewards" title="BOOOK Rewards" lead="Points on every stay, money off the next one, and more the more you stay with us." nodes={[faq(QA)]}>
      {d && !d.on && <p>BOOOK Rewards is paused for now. Your points are kept.</p>}
      <h2>How it works</h2>
      <ol className="list-decimal pl-6 space-y-2 text-muted-foreground">
        <li>Request a stay on any place on <Link href="/book">BOOOK</Link>.</li>
        <li>After your stay, your points arrive in your account with an email.</li>
        <li>Turn points into a code and write it in your next stay request.</li>
      </ol>
      <h2>Ways to earn</h2>
      <ul>
        <li>{r.points_per_dollar} point for every dollar of the nights of a completed stay</li>
        {(d?.ways ?? []).map((w) => <li key={w.label}>{w.label}: {n(w.points)} points</li>)}
      </ul>
      <h2>Tiers and perks</h2>
      <p>Your tier comes from the points you earned in the last 12 months. Each tier keeps the perks of the ones below it.</p>
      <div className="grid sm:grid-cols-2 gap-4 not-prose">{(d?.ladder ?? []).map((t) => (
        <section key={t.name} className="border border-border p-4 bg-card">
          <h3 className="text-xl font-semibold text-foreground">{t.name}</h3>
          <p className="text-sm text-muted-foreground">{t.min_points === 0 ? 'From your first stay' : `From ${n(t.min_points)} points in 12 months`}</p>
          <ul className="mt-2">{t.perks.map((p) => <li key={p}>{p}</li>)}</ul>
        </section>))}</div>
      {r.black_credit_cents > 0 && <p>Black members also get a yearly stay credit of {dollars(r.black_credit_cents)}.</p>}
      <p>Birthday and holiday savings apply to the nights of a stay that includes your birthday or a holiday on our list, and are added to your offer by themselves. Add your date of birth in your account to use them.</p>
      <h2>Questions about Rewards</h2>
      {QA.map((q) => <section key={q.question}><h3 className="font-semibold text-foreground mt-4">{q.question}</h3><p>{q.answer}</p></section>)}
      <p><Link href="/account/rewards">See my points</Link>, or read the <Link href="/guide">guest guide</Link>.</p>
    </ContentPage>
  );
}
