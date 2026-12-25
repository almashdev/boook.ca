import { notFound } from 'next/navigation';
import { PrintButton } from '@/features/owner/PrintButton';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { SERVICES, qrAddress } from '@/lib/cross-sell';
import { qrSvg } from '@/lib/qr';
import { origin } from '@/server/env';
import { requireOwner } from '@/server/owners';

// The printable sign for one property: its QR code with the four choices. Print it or show it on a screen at the property.
export const metadata = { title: 'Guest sign', robots: { index: false, follow: false } };
export default async function SignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { guest } = await requireOwner(`/owner/properties/${id}/sign`);
  const p = await rpc<{ title: string; slug: string; status: string }>('owner_property', { p_session: guest.session, p: { id } }).catch((e) => { if (e instanceof DbRefusal) notFound(); throw e; });
  const svg = qrSvg(qrAddress(origin(), p.slug), { label: `Scan to add a car, a boat, tickets or a chauffeur to your stay at ${p.title}`, size: 320 });
  return (
    <div className="min-h-dvh bg-white pt-24 pb-16 print:pt-0">
      <div className="container mx-auto px-6 max-w-2xl text-center">
        {p.status !== 'live' && <p className="mb-4 border-l-4 border-[#C9A84C] bg-[#F5F3F0] p-3 text-left text-sm print:hidden">This property is not live yet. The code works once it is.</p>}
        <h1 className="text-3xl md:text-4xl font-bold text-[#0A0A0A] mb-2">Add more to your stay</h1>
        <p className="text-lg text-gray-700 mb-6">Scan with your phone camera.</p>
        <div className="mx-auto w-fit max-w-full border border-gray-300 p-2 [&_svg]:max-w-full [&_svg]:h-auto" dangerouslySetInnerHTML={{ __html: svg }} />
        <ul className="mt-6 grid grid-cols-2 gap-2 text-left text-gray-800">{SERVICES.map((s) => <li key={s.id} className="border border-gray-200 p-3 font-medium">{s.title}</li>)}</ul>
        <p className="mt-4 text-sm text-gray-600">{p.title}, with BOOOK</p>
        <div className="mt-6 print:hidden"><PrintButton /></div>
      </div>
    </div>
  );
}
