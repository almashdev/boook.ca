"use client"

import { motion } from "framer-motion"
import Link from "next/link"

export function CTABanner() {
  return (
    <section className="bg-[#0A0A0A]">
      <div className="container mx-auto">
        <div className="grid md:grid-cols-2">
          {/* Left - Start Earning */}
          <motion.div
            initial={{ opacity: 0, x: -40 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="p-12 md:p-16 text-center md:text-left border-b md:border-b-0 md:border-r border-white/10"
          >
            <h3 className="text-2xl md:text-3xl font-bold text-white mb-3">
              Start Earning
            </h3>
            <p className="text-white/60 mb-8">
              For property and vehicle owners
            </p>
            <Link
              href="/owners"
              className="inline-block px-8 py-4 bg-white text-[#0A0A0A] font-medium hover:bg-white/90 transition-colors"
            >
              Get Started
            </Link>
          </motion.div>

          {/* Right - Browse & Book */}
          <motion.div
            initial={{ opacity: 0, x: 40 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="p-12 md:p-16 text-center md:text-left"
          >
            <h3 className="text-2xl md:text-3xl font-bold text-white mb-3">
              Browse & Book
            </h3>
            <p className="text-white/60 mb-8">
              Properties, vehicles, experiences
            </p>
            <Link
              href="/book"
              className="inline-block px-8 py-4 border border-white text-white font-medium hover:bg-white hover:text-[#0A0A0A] transition-colors"
            >
              View Listings
            </Link>
          </motion.div>
        </div>
      </div>
    </section>
  )
}
