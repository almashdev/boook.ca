"use client"

import { motion } from "framer-motion"
import Link from "next/link"
import { 
  Search, 
  Home, 
  Palette, 
  Rocket, 
  Settings,
  CheckCircle2,
  ArrowRight
} from "lucide-react"

const steps = [
  {
    number: "01",
    icon: Search,
    title: "Market Analysis",
    description: "We identify the right market and property type based on STR regulations, demand patterns, and ROI potential.",
  },
  {
    number: "02",
    icon: Home,
    title: "Acquisition Support",
    description: "Guidance on what to buy and where — including deal analysis, comparable research, and revenue projections.",
  },
  {
    number: "03",
    icon: Palette,
    title: "Setup & Furnishing",
    description: "We outfit the property for short-term rental with optimized layouts, professional furnishings, and photography.",
  },
  {
    number: "04",
    icon: Rocket,
    title: "Listing Launch",
    description: "Your property goes live — listed, priced, and optimized across all major platforms on day one.",
  },
  {
    number: "05",
    icon: Settings,
    title: "BOOOK Manages Everything",
    description: "We handle operations. You receive monthly revenue and transparent performance reporting.",
  },
]

const benefits = [
  "Truly passive income from STR investments",
  "Expert guidance through entire acquisition process",
  "Data-driven market and property selection",
  "Professional setup and design",
  "Ongoing management with transparent reporting",
  "Scale your portfolio with confidence",
]

export default function ForInvestorsPage() {
  return (
    <div className="pt-20">
      {/* Hero Section */}
      <section className="py-24 px-6 bg-background">
        <div className="container mx-auto max-w-4xl text-center">
          <motion.h1
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight text-foreground mb-6"
          >
            Short-term rentals as a{" "}
            <span className="text-accent">passive investment.</span>
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-xl text-muted-foreground mb-10"
          >
            We guide you from property selection to fully managed operation.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
          >
            <Link
              href="/contact"
              className="inline-flex items-center gap-2 px-8 py-4 bg-foreground text-background font-medium hover:bg-foreground/90 transition-colors"
            >
              Book a Strategy Call
              <ArrowRight className="w-4 h-4" />
            </Link>
          </motion.div>
        </div>
      </section>

      {/* Steps */}
      <section className="py-24 px-6 bg-secondary">
        <div className="container mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center mb-16"
          >
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-foreground mb-4">
              From Idea to Income
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Our end-to-end process takes you from initial interest to cash-flowing property.
            </p>
          </motion.div>

          <div className="grid gap-8 max-w-4xl mx-auto">
            {steps.map((step, index) => (
              <motion.div
                key={step.number}
                initial={{ opacity: 0, x: index % 2 === 0 ? -40 : 40 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: index * 0.1 }}
                className="flex gap-6 p-6 bg-card border border-border"
              >
                <div className="shrink-0">
                  <div className="w-12 h-12 flex items-center justify-center bg-accent text-accent-foreground">
                    <step.icon className="w-6 h-6" />
                  </div>
                </div>
                <div>
                  <div className="flex items-center gap-3 mb-2">
                    <span className="text-sm font-mono text-muted-foreground">
                      {step.number}
                    </span>
                    <h3 className="text-xl font-semibold text-foreground">
                      {step.title}
                    </h3>
                  </div>
                  <p className="text-muted-foreground">
                    {step.description}
                  </p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Already Own Property Callout */}
      <section className="py-16 px-6 bg-accent">
        <div className="container mx-auto max-w-4xl text-center">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <h3 className="text-2xl md:text-3xl font-bold text-accent-foreground mb-4">
              Already own a property?
            </h3>
            <p className="text-accent-foreground/80 mb-6">
              We can onboard existing properties within 2 weeks. Get started with a full assessment today.
            </p>
            <Link
              href="/for-owners"
              className="inline-flex items-center gap-2 px-6 py-3 bg-accent-foreground text-accent font-medium hover:bg-accent-foreground/90 transition-colors"
            >
              View Property Management
              <ArrowRight className="w-4 h-4" />
            </Link>
          </motion.div>
        </div>
      </section>

      {/* Benefits */}
      <section className="py-24 px-6 bg-background">
        <div className="container mx-auto max-w-4xl">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center mb-12"
          >
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-foreground mb-4">
              Why Invest With BOOOK
            </h2>
          </motion.div>

          <div className="grid md:grid-cols-2 gap-6">
            {benefits.map((item, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, x: -20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: index * 0.05 }}
                className="flex items-start gap-3"
              >
                <CheckCircle2 className="w-5 h-5 text-accent mt-0.5 shrink-0" />
                <span className="text-foreground">{item}</span>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 px-6 bg-[#0A0A0A]">
        <div className="container mx-auto max-w-3xl text-center">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-white mb-6">
              Ready to Start Your STR Investment Journey?
            </h2>
            <p className="text-lg text-white/60 mb-10">
              {"Book a free strategy call to discuss your investment goals and how we can help you achieve them."}
            </p>
            <Link
              href="/contact"
              className="inline-flex items-center gap-2 px-8 py-4 bg-white text-[#0A0A0A] font-medium hover:bg-white/90 transition-colors"
            >
              Book a Strategy Call
              <ArrowRight className="w-4 h-4" />
            </Link>
          </motion.div>
        </div>
      </section>
    </div>
  )
}
