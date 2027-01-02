import Link from 'next/link';
import { breadcrumbs } from '@almash/kit/seo';
import { JsonLd } from '@/features/seo/JsonLd';
import { meta } from '@/features/seo/meta';
import { SITE } from '@/lib/site-seo';
import { CENTRAL, openRoles } from '@/server/careers';
import { KindBar } from '@/features/site/KindBar';

export const metadata = meta({ title: 'Careers at BOOOK', path: '/careers',
  description: 'Open roles at BOOOK in guest support, operations and sales. Read what each role does and apply through the central Almash application in a few minutes.' });

export default async function CareersPage() {
  const { roles } = await openRoles();
  return (
    <div className="min-h-dvh bg-white pt-24 pb-16">
      <JsonLd nodes={[breadcrumbs(SITE, [['Home', '/'], ['Careers']], '/careers')]} />
      <div className="container mx-auto px-6 max-w-4xl">
        <h1 className="text-4xl md:text-5xl font-bold text-[#0A0A0A] mb-4">Careers at BOO<span className="text-[#C9A84C]">O</span>K</h1>
        <p className="text-lg text-gray-700 mb-10">We look after guests, owners and the places between them. If you like clear systems and happy guests, read on.</p>
        <h2 className="text-2xl font-bold text-[#0A0A0A] mb-4">Open roles</h2>
        {roles.length > 0 ? (
          <ul className="space-y-4 mb-10">{roles.map((r) => (
            <li key={r.id} className="border border-gray-200 p-6">
              <h3 className="text-xl font-semibold text-[#0A0A0A] mb-1">{r.title}</h3>
              <p className="text-sm text-gray-500 mb-3">{[r.type, r.location].filter(Boolean).join(' · ')}</p>
              {r.summary && <p className="text-gray-700 mb-4">{r.summary}</p>}
              <a href={r.applyUrl} className="inline-block px-6 py-3 bg-[#C9A84C] text-[#0A0A0A] font-bold">Apply for {r.title}</a>
            </li>))}</ul>
        ) : (
          <p className="mb-10 bg-[#F5F3F0] border-l-4 border-[#C9A84C] p-4">Roles for BOOOK and the shared customer service, operations and sales roles are posted on the central careers page. Applications are read by a person.</p>
        )}
        <p className="flex flex-wrap gap-3"><a href={CENTRAL} className="px-6 py-3 bg-[#0A0A0A] text-white font-medium">See every open role at Almash</a><Link href="/contact" className="px-6 py-3 border border-[#0A0A0A] font-medium">Contact BOOOK</Link></p>
        <KindBar className="mt-10" />
      </div>
    </div>
  );
}
