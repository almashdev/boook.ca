import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { dollars } from '@/lib/money';
import type { CardOpen } from '@/lib/card-open';
import { DbRefusal } from '@/lib/db/repo';
import { AirwallexCard } from '@/features/pay/AirwallexCard';
import { airwallexOnly } from '@/server/airwallex';
import { cardPage } from '@/server/card-page';
import { requireGuest } from '@/server/guest';

export const metadata = { title: 'Pay by card', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
// The card page (Airwallex): a stay from its offer, a damage claim, a tip or a damage deposit hold from the guest's stay.
// The payment was made by the server for the amount the database set; this page only opens the card form for it. Opened
// again after its card form is over, it takes the payment all the same; it says done only when the payment went through.
export default async function CardPayPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ offer?: string; back?: string; claim?: string; hold?: string }> }) {
  const { id } = await params; const { offer, back, claim: c, hold: forHold } = await searchParams;
  const stay = back && /^\/account\/stays\/BK-\d{4,9}$/.test(back) ? back : null;
  const claim = stay && c && /^[0-9a-f-]{36}$/.test(c) ? c : null, hold = !claim && forHold === '1' ? stay : null, tip = claim || hold ? null : stay;
  const token = offer && /^[a-f0-9]{32,80}$/.test(offer) ? offer : null;
  if (!airwallexOnly() || !/^[0-9a-f-]{36}$/.test(id) || (!token && !stay)) notFound();
  const session = claim ? (await requireGuest(stay!)).session : null;
  let o: CardOpen | null = null, trouble: string | null = null;
  try { o = await cardPage(id, claim ? { claim, session: session! } : hold ? { hold } : tip ? { tip } : { offer: token! }); }
  catch (e) { trouble = e instanceof DbRefusal ? e.message : 'The card form could not open. Please try again in a moment: you are never charged twice.'; }
  if (!o && !trouble) notFound();
  if (o?.state === 'go') redirect(o.url);
  const start = claim ? `${stay}#owed` : hold ? `${hold}#deposit` : tip ? `${tip}#tip` : `/offer/${token}`, to = claim ? `${stay}?paid=1#owed` : hold ? `${hold}?held=1#deposit` : tip ? `${tip}?tipped=1#tip` : `/offer/${token}?paid=1`;
  const total = o && 'intent' in o ? dollars(o.intent.amountCents, true) : null;
  const again = <Link href={start} className="underline">{stay ? 'Go to your stay' : 'Go to your offer'}</Link>;
  return (
    <div className="min-h-dvh bg-[#F5F3F0] pt-24 pb-16"><div className="container mx-auto px-4 max-w-md">
      <h1 className="text-2xl font-bold mb-2">{claim ? 'Pay the damage claim' : hold ? 'Hold your damage deposit' : tip ? 'Tip the cleaning team' : 'Pay for your stay'}</h1>
      {total ? <p className="text-gray-700 mb-4">{hold ? `${total} is held on your card and not charged. It goes back after your stay.` : `Total ${total}.`}</p> : null}
      <section className="bg-white border border-[#0A0A0A] p-5">
        {o?.state === 'pay' ? <AirwallexCard key={o.intent.id} checkoutToken={o.token} paymentId={id} total={total!} back={to} hold={!!hold} />
          : o?.state === 'done' ? <p role="status" className="text-sm">{hold ? 'The hold is on your card.' : 'This payment is done.'} <Link href={to} className="underline">Go back</Link>.</p>
          : o?.state === 'checking' ? <p role="status" className="text-sm">Your payment is being checked. Please do not pay again. We email you when it is done. {again}.</p>
          : trouble ? <p role="alert" className="text-sm">{trouble} {again}.</p>
          : <p role="status" className="text-sm">This payment page is not open any more. {again} and start again.</p>}
      </section>
    </div></div>
  );
}
