import { HeroAnimation } from "@/components/home/hero-animation"
import { ServicesSection } from "@/components/home/services-section"
import { SocialProof } from "@/components/home/social-proof"
import { HowItWorks } from "@/components/home/how-it-works"
import { Testimonials } from "@/components/home/testimonials"
import { CTABanner } from "@/components/home/cta-banner"

export default function HomePage() {
  return (
    <>
      <HeroAnimation />
      <ServicesSection />
      <SocialProof />
      <HowItWorks />
      <Testimonials />
      <CTABanner />
    </>
  )
}
