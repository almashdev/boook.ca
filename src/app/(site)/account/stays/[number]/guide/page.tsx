import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PrintButton } from '@/features/owner/PrintButton';
import { GuestGuideBody, type GuestGuideView } from '@/features/site/HouseGuide';
import { rpc } from '@/lib/db/repo';
import { requireGuest } from '@/server/guest';

export const metadata = { title: 'House guide', robots: { index: false, follow: false } };
// The house guide of a stay. The database gives it only while the check-in details are open (app.checkin_details).
export default async function GuidePage({ params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  if (!/^BK-\d{4,9}$/.test(number)) notFound();
  const me = await requireGuest(`/account/stays/${number}/guide`);
  const g = await rpc<GuestGuideView | null>('account_house_guide', { p_session: me.session, p: { number } });
  return (
    <div className="min-h-dvh bg-white pt-24 pb-16 print:pt-0"><div className="container mx-auto px-4 max-w-2xl">
      <p className="text-sm mb-2 print:hidden"><Link href={`/account/stays/${number}`} className="underline">Back to your stay</Link></p>
      <h1 className="text-3xl font-bold mb-4">{g ? `House guide: ${g.listing}` : 'House guide'}</h1>
      {!g ? <p className="text-gray-700">The guide opens together with your check-in details, shortly before you arrive, and closes after your stay.</p> : <><GuestGuideBody g={g} /><div className="mt-6 print:hidden"><PrintButton /></div></>}
    </div></div>
  );
}
