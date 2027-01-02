import { breadcrumbs } from '@almash/kit/seo';
import { CrossSell } from '@/features/site/CrossSell';
import { JsonLd } from '@/features/seo/JsonLd';
import { meta } from '@/features/seo/meta';
import { SITE } from '@/lib/site-seo';
import { KindBar } from '@/features/site/KindBar';

export const metadata = meta({ title: 'Add a Car, Boat or Chauffeur to Your Stay', path: '/services', description: 'Add a car, a boat, a jet ski or a chauffeur to your stay in Toronto and the GTA. Pick one and see where to book it.' });
export default function Page() {
  return (
    <div className="min-h-dvh bg-white pt-24 pb-16">
      <JsonLd nodes={[breadcrumbs(SITE, [['Home', '/'], ['Services']], '/services')]} />
      <div className="container mx-auto px-6 max-w-4xl">
        <h1 className="text-3xl md:text-5xl font-bold text-[#0A0A0A] mb-4">Cars, boats and chauffeurs with your stay</h1>
        <p className="text-lg text-gray-700 mb-8">Staying with us? Add a car, a day on the water or a driver.</p>
        <CrossSell slug={null} />
        <KindBar className="mt-10" />
      </div>
    </div>
  );
}
