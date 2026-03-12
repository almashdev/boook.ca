"use client"

import { motion } from "framer-motion"
import Link from "next/link"
import { 
  FileEdit, 
  CalendarCheck, 
  Truck, 
  Sparkles, 
  ShieldCheck,
  Users,
  CheckCircle2
} from "lucide-react"

const services = [
  {
    icon: FileEdit,
    title: "Listing & Pricing Optimization",
    description: "Professional photos and competitive pricing that attracts quality renters.",
  },
  {
    icon: CalendarCheck,
    title: "Booking & Guest Vetting",
    description: "We screen all renters and manage the entire booking process.",
  },
  {
    icon: Truck,
    title: "Delivery & Pickup",
    description: "Convenient vehicle delivery and pickup for every rental.",
  },
  {
    icon: Sparkles,
    title: "Cleaning & Detailing",
    description: "Your vehicle is professionally cleaned between every rental.",
  },
  {
    icon: ShieldCheck,
    title: "Claims & Incident Support",
    description: "We handle insurance claims and any incidents that arise.",
  },
  {
    icon: Users,
    title: "Your Account or Ours",
    description: "Run under your own Turo/RideAlike account or under BOOOK's managed fleet.",
  },
]

const benefits = [
  "Earn passive income from your idle vehicle",
  "Zero effort — we handle everything",
  "Professional insurance and liability coverage",
  "Flexible arrangement options",
  "Transparent earnings and reporting",
  "Vehicles maintained to highest standards",
]

export default function ForVehiclesPage() {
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
            Your car earns{" "}
            <span className="text-accent">while it sits.</span>
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-xl text-muted-foreground mb-10"
          >
            We manage Turo-style vehicle rentals from listing to delivery.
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
              Estimate My Vehicle Income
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

      {/* How It Works */}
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
              What We Handle
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              From listing your vehicle to delivering it to renters — we do everything.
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

      {/* Flexible Options */}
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
              Two Ways to Work With Us
            </h2>
          </motion.div>

          <div className="grid md:grid-cols-2 gap-8">
            <motion.div
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5 }}
              className="p-8 border border-border bg-card"
            >
              <h3 className="text-xl font-semibold text-foreground mb-4">
                Use Your Own Account
              </h3>
              <p className="text-muted-foreground mb-6">
                Keep your existing Turo or RideAlike account. We operate your vehicle under your profile, maintaining your reviews and history.
              </p>
              <ul className="flex flex-col gap-3">
                <li className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CheckCircle2 className="w-4 h-4 text-accent" />
                  Keep your existing profile and reviews
                </li>
                <li className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CheckCircle2 className="w-4 h-4 text-accent" />
                  Direct payouts to your account
                </li>
                <li className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CheckCircle2 className="w-4 h-4 text-accent" />
                  Full transparency on bookings
                </li>
              </ul>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="p-8 border border-accent bg-card"
            >
              <div className="flex items-center gap-2 mb-4">
                <h3 className="text-xl font-semibold text-foreground">
                  {"Join BOOOK's Managed Fleet"}
                </h3>
                <span className="px-2 py-0.5 text-xs font-medium bg-accent text-accent-foreground">
                  Popular
                </span>
              </div>
              <p className="text-muted-foreground mb-6">
                We list your vehicle under our optimized fleet account with higher visibility and more bookings.
              </p>
              <ul className="flex flex-col gap-3">
                <li className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CheckCircle2 className="w-4 h-4 text-accent" />
                  Higher visibility from fleet reputation
                </li>
                <li className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CheckCircle2 className="w-4 h-4 text-accent" />
                  Optimized pricing across fleet
                </li>
                <li className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CheckCircle2 className="w-4 h-4 text-accent" />
                  Monthly consolidated payouts
                </li>
              </ul>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Benefits */}
      <section className="py-24 px-6 bg-secondary">
        <div className="container mx-auto max-w-4xl">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center mb-12"
          >
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-foreground mb-4">
              Why Vehicle Owners Love BOOOK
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
              See What Your Vehicle Could Earn
            </h2>
            <p className="text-lg text-white/60 mb-10">
              Use our calculator to get an instant estimate based on your vehicle type and market.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/calculator"
                className="px-8 py-4 bg-white text-[#0A0A0A] font-medium hover:bg-white/90 transition-colors"
              >
                Estimate My Vehicle Income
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
