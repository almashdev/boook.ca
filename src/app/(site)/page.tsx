import { HeroSection } from '@/features/site/HeroSection';
import { KindBar } from '@/features/site/KindBar';
import { KindTiles } from '@almash/kit/by-category/KindTiles';
import { kindTiles } from '@/server/pick';
import { GuestExperience } from '@/features/site/home/guest-experience';
import { CTABanner } from '@/features/site/home/cta-banner';
import { LocalNear } from '@/features/supply/LocalNear';
import { meta } from '@/features/seo/meta';

export const metadata = meta({ title: 'BOOOK: Cars, Boats, Jet Skis, Stays and Chauffeurs', rawTitle: true, path: '/', share: 'Book with more',
  description: 'One list to book a car, a boat, a jet ski, a small stay or a chauffeur: our own stays in Toronto and the GTA, and local businesses across Canada.' });

// The search, the five things to book, real local businesses near Toronto, how booking works, and the owners' side.
export default async function HomePage() {
  const kinds = await kindTiles().catch(() => []);
  return (
    <>
      <HeroSection />
      <section className="px-6 pt-8 md:pt-16 pb-6 bg-white">
        <div className="container mx-auto">
          <KindTiles kinds={kinds} title="Pick a kind. We pick the place." lead="Tell us the days. We pick the lowest price that fits, and you see it before you send anything." />
          <p className="mt-8 mb-3 text-gray-700">Or look through everything yourself:</p>
          <KindBar />
          <LocalNear kinds={['boat', 'jet_ski', 'stay', 'chauffeur']} size={3} />
        </div>
      </section>
      <GuestExperience />
      <CTABanner />
    </>
  );
}
