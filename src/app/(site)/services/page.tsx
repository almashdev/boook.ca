import { breadcrumbs } from '@almash/kit/seo';
import { CrossSell } from '@/features/site/CrossSell';
import { JsonLd } from '@/features/seo/JsonLd';
import { meta } from '@/features/seo/meta';
import { SITE } from '@/lib/site-seo';

export const metadata = meta({ title: 'Cars, Boats, Tickets and Chauffeur', path: '/services', description: 'Rent a car, a boat or a jet ski, buy tickets or order a chauffeur through BOOOK, the same team that looks after your stay in Toronto and the GTA.' });
export default function Page() {
  return (
    <div className="min-h-dvh bg-white pt-24 pb-16">
      <JsonLd nodes={[breadcrumbs(SITE, [['Home', '/'], ['Services']], '/services')]} />
      <div className="container mx-auto px-6 max-w-4xl">
        <h1 className="text-3xl md:text-5xl font-bold text-[#0A0A0A] mb-4">Cars, boats, tickets and chauffeur</h1>
        <p className="text-lg text-gray-700 mb-8">Staying with us? Add a car, a day on the water, tickets or a driver. We arrange it for you.</p>
        <CrossSell slug={null} />
      </div>
    </div>
  );
}
