import { notFound } from 'next/navigation';
import { testPay } from '@/server/actions/guest';
import { isProduction } from '@/server/env';
import { payProvider } from '@/server/stays';

export const metadata = { title: 'Test payment', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
// The stand-in for the provider's payment page, outside production only, so the sign-and-pay flow can be walked end
// to end before the payment account exists. In production this page does not exist.
export default async function TestPayPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ offer?: string; back?: string; claim?: string }> }) {
  const { id } = await params; const { offer, back, claim } = await searchParams;
  const tipBack = back && /^\/account\/stays\/BK-\d{4,9}$/.test(back) ? back : null;
  if (isProduction() || payProvider() !== 'fake' || !/^[0-9a-f-]{36}$/.test(id) || ((!offer || !/^[a-f0-9]{32,80}$/.test(offer)) && !tipBack)) notFound();
  return (
    <div className="min-h-dvh bg-[#F5F3F0] pt-24 pb-16"><div className="container mx-auto px-4 max-w-md">
      <h1 className="text-2xl font-bold mb-2">Test payment page</h1>
      <p className="text-sm text-gray-700 mb-4">No card is charged here. This page stands in for the payment provider until the payment account is connected.</p>
      <form action={testPay} className="grid gap-2 bg-white border border-gray-200 p-5">
        <input type="hidden" name="payment_id" value={id} /><input type="hidden" name="offer" value={offer ?? ""} />{tipBack && <input type="hidden" name="back" value={tipBack} />}{claim && <input type="hidden" name="claim" value="1" />}
        <button name="outcome" value="paid" className="py-3 bg-[#0A0A0A] text-white font-medium">Pay (test)</button>
        <button name="outcome" value="fail" className="py-3 border border-[#0A0A0A] font-medium">Card refused (test)</button>
      </form></div></div>
  );
}
