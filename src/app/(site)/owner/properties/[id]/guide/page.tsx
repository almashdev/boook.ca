import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Box, btn, field, Note, OwnerPage } from '@/features/owner/ui';
import { PrintButton } from '@/features/owner/PrintButton';
import { GuideForm, type GuideView } from '@/features/site/HouseGuide';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { torontoDay } from '@/lib/toronto-day';
import { qrSvg } from '@/lib/qr';
import { houseGuideSave } from '@/server/actions/owner';
import { origin } from '@/server/env';
import { requireOwner } from '@/server/owners';

// The owner writes the house guide, and prints the sign with its code. The sign holds no secret: the code opens the guide
// only for the signed-in guest of a current stay.
export default async function OwnerGuide({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { guest, home } = await requireOwner(`/owner/properties/${id}/guide`);
  const g = await rpc<GuideView>('owner_house_guide', { p_session: guest.session, p: { listing_id: id } }).catch((e) => { if (e instanceof DbRefusal) notFound(); throw e; });
  const svg = qrSvg(`${origin()}/account/house/${id}`, { label: `Scan to open the house guide of ${g.listing}`, size: 260 });
  return (<>
    <div className="print:hidden"><OwnerPage title="House guide" lead={`${g.listing}. Guests see it only while their check-in details are open: a signed, paid stay, shortly before check-in to the end of the stay.`} current="/owner" unread={home.unread}>
      <Note sp={await searchParams} />
      <p className="text-sm mb-4"><Link href={`/owner/properties/${id}`} className="underline">Back to the property</Link></p>
      <Box title="What guests need to know"><GuideForm g={g} action={houseGuideSave} back={`/owner/properties/${id}/guide`} field={field} button={btn} />
        {g.guide && <p className="text-sm text-gray-600 mt-3">Last saved {torontoDay(g.guide.updated_at)} by {g.guide.updated_by === 'owner' ? 'you' : 'our team'}.</p>}</Box>
      <Box title="The code for the property"><p className="text-sm text-gray-700 mb-3">Print this sign and leave it inside. The code opens the guide only for the guest who is staying, signed in. Nothing secret is on the sign.</p>
        <div className="w-fit max-w-full border border-gray-300 p-2 mb-3 [&_svg]:max-w-full [&_svg]:h-auto" dangerouslySetInnerHTML={{ __html: svg }} /><PrintButton /></Box>
    </OwnerPage></div>
    <div className="hidden print:block text-center p-8"><p className="text-4xl font-bold mb-2">Welcome</p><p className="text-xl mb-6">Scan for wifi, heating, garbage day and more.</p><div className="mx-auto w-fit" dangerouslySetInnerHTML={{ __html: svg }} />
      <p className="mt-6 text-lg">Sign in with the email address you booked with.</p><p className="mt-2 text-sm">{g.listing}, with BOOOK</p></div>
  </>);
}
