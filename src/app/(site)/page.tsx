import { HeroSection } from '@/features/site/HeroSection';
import { ServicesSection } from '@/features/site/home/services-section';
import { GuestExperience } from '@/features/site/home/guest-experience';
import { SocialProof } from '@/features/site/home/social-proof';
import { Calculator } from '@/features/site/Calculator';
import { HowItWorks } from '@/features/site/home/how-it-works';
import { CTABanner } from '@/features/site/home/cta-banner';
import { TripleO } from '@/features/site/TripleO';
import { meta } from '@/features/seo/meta';

export const metadata = meta({ title: 'BOOOK: Book an Extra Night, Stay, or Experience', rawTitle: true, path: '/', share: 'Book with more',
  description: 'Short-term and monthly stays in Toronto and the GTA, with vehicles, boats, clubs and events to add. Owners: full-service rental management.' });

// The home page of the existing site, section for section. Testimonials were removed until real, sourced reviews exist.
export default function HomePage() {
  return (
    <>
      <HeroSection />
      <ServicesSection />
      <GuestExperience />
      <SocialProof />
      <div className="py-8 bg-[#F8F7F5] text-[#CCCCCC]"><TripleO /></div>
      <Calculator />
      <div className="py-8 bg-[#F8F7F5] text-[#CCCCCC]"><TripleO /></div>
      <HowItWorks />
      <CTABanner />
    </>
  );
}
