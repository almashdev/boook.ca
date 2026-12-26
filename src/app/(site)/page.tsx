import { HeroSection } from '@/features/site/HeroSection';
import { KindBar } from '@/features/site/KindBar';
import { GuestExperience } from '@/features/site/home/guest-experience';
import { CTABanner } from '@/features/site/home/cta-banner';
import { LocalNear } from '@/features/supply/LocalNear';
import { meta } from '@/features/seo/meta';

export const metadata = meta({ title: 'BOOOK: Cars, Boats, Jet Skis, Stays and Chauffeurs', rawTitle: true, path: '/', share: 'Book with more',
  description: 'One list to book a car, a boat, a jet ski, a small stay or a chauffeur: our own stays in Toronto and the GTA, and local businesses across Canada.' });

// The search, the five things to book, real local businesses near Toronto, how booking works, and the owners' side.
export default function HomePage() {
  return (
    <>
      <HeroSection />
      <section className="px-6 pt-8 md:pt-16 pb-6 bg-white">
        <div className="container mx-auto">
          <h2 className="text-2xl md:text-4xl font-bold text-[#0A0A0A] mb-4 md:mb-6">What would you like to book?</h2>
          <KindBar />
          <LocalNear kinds={['boat', 'jet_ski', 'stay', 'chauffeur']} size={3} />
        </div>
      </section>
      <GuestExperience />
      <CTABanner />
    </>
  );
}
