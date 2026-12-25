import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { GuestGuideView } from '@/features/site/HouseGuide';
import { rpc } from '@/lib/db/repo';
import { requireGuest } from '@/server/guest';

export const metadata = { title: 'House guide', robots: { index: false, follow: false } };
// Where the code inside a property leads: the signed-in guest of a current stay there goes on to its guide. Anyone else
// learns nothing about the property, not even its name.
export default async function HouseCode({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const me = await requireGuest(`/account/house/${id}`);
  const g = await rpc<GuestGuideView | null>('account_house_guide', { p_session: me.session, p: { listing_id: id } });
  if (g) redirect(`/account/stays/${g.number}/guide`);
  return (
    <div className="min-h-dvh bg-[#F5F3F0] pt-24 pb-16"><div className="container mx-auto px-4 max-w-2xl"><h1 className="text-3xl font-bold mb-3">This guide is for the guests staying here</h1>
      <p className="text-gray-700 mb-2">You are signed in as {me.email}. The guide opens for the guest who booked, from shortly before check-in to the end of the stay.</p>
      <p className="text-gray-700 mb-6">Booked with another email address? Sign out and sign in with that one.</p><Link href="/account" className="inline-block px-6 py-3 bg-[#0A0A0A] text-white font-medium">See your stays</Link></div></div>
  );
}
