import Link from 'next/link';
import { notFound } from 'next/navigation';
import { dollars } from '@/lib/money';
import { AirwallexCard } from '@/features/pay/AirwallexCard';
import { HelcimCard } from '@/features/pay/HelcimCard';
import { airwallexFor, airwallexOnly } from '@/server/airwallex';
import { helcimFor, helcimOnly } from '@/server/helcim';

export const metadata = { title: 'Pay by card', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
// The card page (Airwallex by default, or Helcim): a stay from its offer, or a tip from the guest's stay.
// The payment was made by the server for the amount the database set; this page only opens the card form for it.
export default async function CardPayPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ offer?: string; back?: string }> }) {
  const { id } = await params; const { offer, back } = await searchParams;
  const tipBack = back && /^\/account\/stays\/BK-\d{4,9}$/.test(back) ? back : null;
  const offerBack = offer && /^[a-f0-9]{32,80}$/.test(offer) ? `/offer/${offer}` : null;
  const h = helcimOnly(), aw = h ? null : airwallexOnly();
  if ((!h && !aw) || !/^[0-9a-f-]{36}$/.test(id) || (!offerBack && !tipBack)) notFound();
  const i = await (h ? helcimFor(h, id) : airwallexFor(aw!, id)).catch(() => null);
  if (!i || i.metadata?.payment_id !== id) notFound();
  const to = tipBack ? `${tipBack}?tipped=1#tip` : `${offerBack}?paid=1`;
  return (
    <div className="min-h-dvh bg-[#F5F3F0] pt-24 pb-16"><div className="container mx-auto px-4 max-w-md">
      <h1 className="text-2xl font-bold mb-2">{tipBack ? 'Tip the cleaning team' : 'Pay for your stay'}</h1>
      <p className="text-gray-700 mb-4">Total {dollars(i.amountCents, true)}.</p>
      <section className="bg-white border border-[#0A0A0A] p-5">
        {i.clientSecret ? (aw ? <AirwallexCard checkoutToken={i.clientSecret} paymentId={id} total={dollars(i.amountCents, true)} back={to} /> : <HelcimCard checkoutToken={i.clientSecret} paymentId={id} total={dollars(i.amountCents, true)} back={to} />)
          : <p role="status" className="text-sm">This payment is done. <Link href={to} className="underline">Go back</Link>.</p>}
      </section>
    </div></div>
  );
}
