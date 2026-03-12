import { HeroSection } from "@/components/HeroSection"
import { ServicesSection } from "@/components/home/services-section"
import { SocialProof } from "@/components/home/social-proof"
import { Calculator } from "@/components/Calculator"
import { HowItWorks } from "@/components/home/how-it-works"
import { Testimonials } from "@/components/home/testimonials"
import { CTABanner } from "@/components/home/cta-banner"

export default function HomePage() {
  return (
    <>
      <HeroSection />
      <ServicesSection />
      <SocialProof />
      <Calculator />
      <HowItWorks />
      <Testimonials />
      <CTABanner />
    </>
  )
}
