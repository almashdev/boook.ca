import Link from 'next/link';

export const metadata = { title: 'Unsubscribe | BOOOK', robots: { index: false, follow: false } };
export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const done = (await searchParams).done, dates = done === 'dates', ok = done === '1' || dates;
  return (
    <div className="min-h-dvh bg-white pt-28 pb-16"><div className="container mx-auto px-6 max-w-xl">
      <h1 className="text-3xl font-bold text-[#0A0A0A] mb-3">{dates ? 'Your date alerts are stopped' : ok ? 'You are unsubscribed' : 'This link has expired'}</h1>
      <p className="text-lg text-gray-700 mb-8">{dates ? 'We will send you no more emails about open dates. You can ask again on any place at any time.' : ok ? 'BOOOK will send you no more offers. Emails about a stay you have requested still reach you.' : 'Use the unsubscribe link in the latest BOOOK email, or write to us and we remove you by hand.'}</p>
      <Link href="/" className="px-6 py-3 bg-[#0A0A0A] text-white font-medium">Back to BOOOK</Link>
    </div></div>
  );
}
