"use client"

import { motion } from "framer-motion"
import Link from "next/link"
import { 
  FileEdit, 
  TrendingUp, 
  MessageCircle, 
  Sparkles, 
  Key, 
  Star, 
  Gift,
  CheckCircle2,
  MapPin
} from "lucide-react"

const services = [
  {
    icon: FileEdit,
    title: "Listing Creation & Optimization",
    description: "Professional photography, compelling descriptions, and SEO-optimized listings.",
  },
  {
    icon: TrendingUp,
    title: "Dynamic Pricing & Revenue Management",
    description: "AI-powered pricing that maximizes your earnings based on demand.",
  },
  {
    icon: MessageCircle,
    title: "24/7 Guest Communication",
    description: "Round-the-clock support for all guest inquiries and issues.",
  },
  {
    icon: Sparkles,
    title: "Cleaning, Turnover & Maintenance",
    description: "Professional cleaning and maintenance coordination after every stay.",
  },
  {
    icon: Key,
    title: "Check-in Logistics",
    description: "Seamless self check-in setup and guest arrival coordination.",
  },
  {
    icon: Star,
    title: "Review Management",
    description: "Proactive review solicitation and professional response management.",
  },
  {
    icon: Gift,
    title: "Concierge Upsell Revenue Share",
    description: "Earn extra from concierge services booked by your guests.",
  },
]

const trustSignals = [
  { value: "7+", label: "Years Experience" },
  { value: "150+", label: "Properties Managed" },
  { value: "GTA + USA", label: "Markets" },
]

export default function ForOwnersPage() {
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
            Your property. Our operation.{" "}
            <span className="text-accent">Your income.</span>
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-xl text-muted-foreground mb-10"
          >
            Full-service Airbnb management across the GTA and US markets.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="flex flex-col sm:flex-row gap-4 justify-center"
          >
            <Link
              href="/calculator"
              className="px-8 py-4 bg-foreground text-background font-medium hover:bg-foreground/90 transition-colors"
            >
              Estimate My Property Income
            </Link>
            <a
              href="https://wa.me/1234567890"
              target="_blank"
              rel="noopener noreferrer"
              className="px-8 py-4 border border-foreground text-foreground font-medium hover:bg-foreground hover:text-background transition-colors"
            >
              Chat on WhatsApp
            </a>
          </motion.div>
        </div>
      </section>

      {/* Services Grid */}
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
              Everything We Handle
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              From listing to earning — we manage every aspect of your short-term rental.
            </p>
          </motion.div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {services.map((service, index) => (
              <motion.div
                key={service.title}
                initial={{ opacity: 0, y: 40 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: index * 0.05 }}
                className="p-6 bg-card border border-border hover:border-accent transition-colors"
              >
                <service.icon className="w-8 h-8 text-accent mb-4" />
                <h3 className="text-lg font-semibold text-foreground mb-2">
                  {service.title}
                </h3>
                <p className="text-muted-foreground text-sm">
                  {service.description}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Trust Signals */}
      <section className="py-16 px-6 bg-[#0A0A0A]">
        <div className="container mx-auto">
          <div className="grid grid-cols-3 gap-8">
            {trustSignals.map((signal, index) => (
              <motion.div
                key={signal.label}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: index * 0.1 }}
                className="text-center"
              >
                <p className="text-3xl md:text-4xl font-bold text-white mb-2">
                  {signal.value}
                </p>
                <p className="text-sm text-white/60">{signal.label}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Why Choose Us */}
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
              Why Property Owners Choose BOOOK
            </h2>
          </motion.div>

          <div className="grid md:grid-cols-2 gap-6">
            {[
              "Maximized revenue through dynamic pricing",
              "Zero vacancy stress with our booking management",
              "Professional guest vetting and screening",
              "Transparent reporting and monthly payouts",
              "Local teams in GTA and expanding US markets",
              "Concierge upsell revenue sharing",
            ].map((item, index) => (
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

      {/* Markets */}
      <section className="py-16 px-6 bg-secondary">
        <div className="container mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="flex flex-col md:flex-row items-center justify-center gap-8"
          >
            <div className="flex items-center gap-2">
              <MapPin className="w-5 h-5 text-accent" />
              <span className="text-foreground font-medium">GTA:</span>
              <span className="text-muted-foreground">
                Toronto, Mississauga, Vaughan, Markham, Oakville
              </span>
            </div>
            <div className="flex items-center gap-2">
              <MapPin className="w-5 h-5 text-accent" />
              <span className="text-foreground font-medium">USA:</span>
              <span className="text-muted-foreground">
                Expanding markets available
              </span>
            </div>
          </motion.div>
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
              See What Your Property Could Earn
            </h2>
            <p className="text-lg text-white/60 mb-10">
              Use our calculator to get an instant estimate, or reach out for a personalized assessment.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/calculator"
                className="px-8 py-4 bg-white text-[#0A0A0A] font-medium hover:bg-white/90 transition-colors"
              >
                Estimate My Property Income
              </Link>
              <a
                href="https://wa.me/1234567890"
                target="_blank"
                rel="noopener noreferrer"
                className="px-8 py-4 border border-white text-white font-medium hover:bg-white hover:text-[#0A0A0A] transition-colors"
              >
                Contact Us
              </a>
            </div>
          </motion.div>
        </div>
      </section>
    </div>
  )
}
