import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { breadcrumbs } from '@almash/kit/seo';
import { KindTiles } from '@almash/kit/by-category/KindTiles';
import { JsonLd } from '@/features/seo/JsonLd';
import { meta } from '@/features/seo/meta';
import { PickForm } from '@/features/site/PickForm';
import { PICK_STAYS, readPick } from '@/lib/pick';
import { SITE } from '@/lib/site-seo';
import { torontoToday } from '@/lib/toronto-day';
import { kindTiles, pickFor, pickKinds } from '@/server/pick';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  return meta({ title: 'Pick a Kind, We Pick the Place', path: '/pick', noindex: Object.keys(await searchParams).length > 0,
    description: 'Say what you want, where and when: a cottage, a hotel, a boat, a jet ski or a car with a driver. We pick the lowest price that fits your days.' });
}

// Book by kind (platform REQ-148): the kind, the place and the days, then the page of the listing we picked, with its price and the
// request already filled in.
export default async function PickPage({ searchParams }: Props) {
  const q = await searchParams, today = torontoToday(), a = readPick(q, today), kinds = await pickKinds(), kind = kinds.find((k) => k.code === a.kind);
  let none = false, failed = false;
  if (kind && a.from && (a.to || q.to === '')) {
    const to = await pickFor(a).catch(() => undefined);
    if (to) redirect(to);
    none = to === null;
    failed = to === undefined;
  }
  return (
    <div className="min-h-dvh bg-white pt-24 pb-16"><div className="container mx-auto px-4 sm:px-6 max-w-4xl">
      <JsonLd nodes={[breadcrumbs(SITE, [['Home', '/'], ['Pick a kind']], '/pick')]} />
      <h1 className="text-3xl md:text-5xl font-bold text-[#0A0A0A] mb-2">{kind ? kind.label : 'Pick a kind. We pick the place.'}</h1>
      <p className="text-gray-700 md:text-lg mb-6">{kind ? 'Say where and when. We pick the lowest price that fits, and you see it before you send anything.' : 'The lowest price that fits your days, and you see it before you send anything.'}</p>
      {none && <p role="alert" data-testid="none" className="mb-6 bg-[#F5F3F0] border-l-4 border-[#C9A84C] p-4 text-[#0A0A0A]">Nothing of this kind fits those days there. Try other days or another place, or <Link href="/book" className="underline">look through the whole list</Link>.</p>}
      {failed && <p role="alert" className="mb-6 bg-[#F5F3F0] border-l-4 border-[#C9A84C] p-4 text-[#0A0A0A]">Those days could not be checked. Try again, or try other days.</p>}
      {kind ? <><PickForm kind={{ code: kind.code, stay: PICK_STAYS.has(kind.code) }} start={a} today={today} /><p className="mt-6"><Link href="/pick" className="underline">Pick another kind</Link></p></>
        : <KindTiles kinds={await kindTiles()} title="What would you like to book?" />}
    </div></div>
  );
}
