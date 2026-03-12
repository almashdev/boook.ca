"use client"

import { motion } from "framer-motion"
import Link from "next/link"
import { Eye, Cog, Users, Heart, MapPin } from "lucide-react"

const values = [
  {
    icon: Eye,
    title: "Transparency",
    description: "Clear reporting, honest communication, and no hidden fees. You always know where your money goes.",
  },
  {
    icon: Cog,
    title: "Systems-driven",
    description: "We build repeatable processes that deliver consistent results across every property and vehicle.",
  },
  {
    icon: Users,
    title: "Owner-first",
    description: "Your success is our success. Every decision we make is designed to maximize your returns.",
  },
  {
    icon: Heart,
    title: "Guest-obsessed",
    description: "Happy guests mean better reviews, higher occupancy, and more revenue for you.",
  },
]

const gtaMarkets = ["Toronto", "Mississauga", "Vaughan", "Markham", "Oakville"]

const stats = [
  { value: "7+", label: "Years in Property Rental" },
  { value: "9+", label: "Years in Maintenance" },
  { value: "5+", label: "Years in Vehicle Rental" },
  { value: "150+", label: "Assets Managed" },
]

export default function AboutPage() {
  return (
    <div className="pt-20">
      {/* Hero */}
      <section className="py-24 px-6 bg-background">
        <div className="container mx-auto max-w-4xl text-center">
          <motion.h1
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight text-foreground mb-6"
          >
            About BOOOK
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-xl text-muted-foreground"
          >
            Book with more.
          </motion.p>
        </div>
      </section>

      {/* Story */}
      <section className="py-24 px-6 bg-secondary">
        <div className="container mx-auto max-w-3xl">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <h2 className="text-3xl font-bold tracking-tight text-foreground mb-8">
              Our Story
            </h2>
            <div className="prose prose-lg text-muted-foreground">
              <p className="mb-6">
                BOOOK was founded in Toronto by a team with deep expertise in hospitality, property management, and vehicle services. With over 7 years in property rental, 9 years in maintenance operations, and 5 years managing vehicle fleets, we saw an opportunity to bring professional-grade management to individual owners.
              </p>
              <p className="mb-6">
                Too many property and vehicle owners were leaving money on the table — struggling with listings, guest communication, maintenance coordination, and the countless details that make the difference between mediocre and exceptional returns.
              </p>
              <p>
                Today, we operate across the Greater Toronto Area and select US markets, helping owners maximize their passive income while delivering memorable experiences to every guest who books through our network.
              </p>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Stats */}
      <section className="py-16 px-6 bg-[#0A0A0A]">
        <div className="container mx-auto">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            {stats.map((stat, index) => (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: index * 0.1 }}
                className="text-center"
              >
                <p className="text-3xl md:text-4xl font-bold text-white mb-2">
                  {stat.value}
                </p>
                <p className="text-sm text-white/60">{stat.label}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Mission */}
      <section className="py-24 px-6 bg-background">
        <div className="container mx-auto max-w-3xl text-center">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <h2 className="text-3xl font-bold tracking-tight text-foreground mb-6">
              Our Mission
            </h2>
            <p className="text-xl text-muted-foreground leading-relaxed">
              To help owners earn more passively while delivering better experiences to every guest. We believe professional management should be accessible to everyone — not just large portfolios and corporate landlords.
            </p>
          </motion.div>
        </div>
      </section>

      {/* Values */}
      <section className="py-24 px-6 bg-secondary">
        <div className="container mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center mb-16"
          >
            <h2 className="text-3xl font-bold tracking-tight text-foreground mb-4">
              Our Values
            </h2>
          </motion.div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {values.map((value, index) => (
              <motion.div
                key={value.title}
                initial={{ opacity: 0, y: 40 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: index * 0.1 }}
                className="p-6 bg-card border border-border"
              >
                <value.icon className="w-8 h-8 text-accent mb-4" />
                <h3 className="text-lg font-semibold text-foreground mb-2">
                  {value.title}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {value.description}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Markets */}
      <section className="py-24 px-6 bg-background">
        <div className="container mx-auto max-w-4xl">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center mb-12"
          >
            <h2 className="text-3xl font-bold tracking-tight text-foreground mb-4">
              Where We Operate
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
              <div className="flex items-center gap-2 mb-4">
                <MapPin className="w-5 h-5 text-accent" />
                <h3 className="text-xl font-semibold text-foreground">
                  Greater Toronto Area
                </h3>
              </div>
              <div className="flex flex-wrap gap-2">
                {gtaMarkets.map((market) => (
                  <span
                    key={market}
                    className="px-3 py-1 bg-secondary text-secondary-foreground text-sm"
                  >
                    {market}
                  </span>
                ))}
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="p-8 border border-border bg-card"
            >
              <div className="flex items-center gap-2 mb-4">
                <MapPin className="w-5 h-5 text-accent" />
                <h3 className="text-xl font-semibold text-foreground">
                  United States
                </h3>
              </div>
              <p className="text-muted-foreground">
                Expanding markets available on request. Contact us to discuss opportunities in your region.
              </p>
            </motion.div>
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
              Ready to work with us?
            </h2>
            <p className="text-lg text-white/60 mb-10">
              {"Whether you're a property owner, vehicle owner, or investor — we'd love to hear from you."}
            </p>
            <Link
              href="/contact"
              className="inline-block px-8 py-4 bg-white text-[#0A0A0A] font-medium hover:bg-white/90 transition-colors"
            >
              Get in Touch
            </Link>
          </motion.div>
        </div>
      </section>
    </div>
  )
}
