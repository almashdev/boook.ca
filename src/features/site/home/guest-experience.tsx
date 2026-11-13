"use client"

import Link from "next/link"
import { motion } from "framer-motion"
import { Star, MapPin, Key, Headphones } from "lucide-react"

const perks = [
  {
    icon: Star,
    title: "Curated Properties",
    description: "Hand-picked homes and suites, verified for quality and comfort before you ever check in.",
  },
  {
    icon: MapPin,
    title: "Prime Locations",
    description: "Properties in the best neighbourhoods, close to where you need to be.",
  },
  {
    icon: Key,
    title: "Seamless Check-In",
    description: "Keyless entry, flexible arrival times, no awkward handoffs or waiting around.",
  },
  {
    icon: Headphones,
    title: "24/7 Guest Support",
    description: "Real humans available around the clock. Something feels off? We sort it.",
  },
]

export function GuestExperience() {
  return (
    <section className="py-24 px-6 bg-[#F8F7F5]">
      <div className="container mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.6 }}
          className="mb-16"
        >
          <p className="text-sm font-medium text-[#C9A84C] tracking-widest uppercase mb-3">
            For Guests
          </p>
          <h2 className="text-3xl md:text-5xl font-bold text-[#0A0A0A] max-w-xl leading-tight">
            Stay somewhere that feels like home
          </h2>
        </motion.div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-10">
          {perks.map((perk, index) => (
            <motion.div
              key={perk.title}
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.6, delay: index * 0.1 }}
            >
              <perk.icon className="w-8 h-8 text-[#C9A84C] mb-4" />
              <h3 className="text-lg font-semibold text-[#0A0A0A] mb-2">
                {perk.title}
              </h3>
              <p className="text-gray-600 text-sm leading-relaxed">
                {perk.description}
              </p>
            </motion.div>
          ))}
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-50px" }}
          transition={{ duration: 0.6, delay: 0.4 }}
          className="mt-12"
        >
          <Link
            href="/book"
            className="inline-flex items-center gap-2 bg-[#0A0A0A] text-white px-8 py-4 font-semibold hover:bg-[#C9A84C] transition-colors duration-200"
          >
            Browse Stays
          </Link>
        </motion.div>
      </div>
    </section>
  )
}
