import { HeroSection } from "@/components/HeroSection"
import { ServicesSection } from "@/components/home/services-section"
import { GuestExperience } from "@/components/home/guest-experience"
import { SocialProof } from "@/components/home/social-proof"
import { Calculator } from "@/components/Calculator"
import { HowItWorks } from "@/components/home/how-it-works"
import { Testimonials } from "@/components/home/testimonials"
import { CTABanner } from "@/components/home/cta-banner"
import { TripleO } from "@/components/TripleO"

export default function HomePage() {
  return (
    <>
      <HeroSection />
      <ServicesSection />
      <GuestExperience />
      <SocialProof />
      <div className="py-8 bg-[#F8F7F5] text-[#CCCCCC]">
        <TripleO />
      </div>
      <Calculator />
      <div className="py-8 bg-[#F8F7F5] text-[#CCCCCC]">
        <TripleO />
      </div>
      <HowItWorks />
      <Testimonials />
      <CTABanner />
    </>
  )
}
