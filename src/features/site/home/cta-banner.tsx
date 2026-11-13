"use client"

import { motion } from "framer-motion"
import Link from "next/link"

export function CTABanner() {
  return (
    <section className="bg-[#0A0A0A]">
      <div className="flex flex-col md:flex-row">
        {/* Left */}
        <motion.div
          initial={{ opacity: 0, x: -40 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.6 }}
          className="flex-1 py-20 px-12 flex flex-col justify-center border-b md:border-b-0 md:border-r border-white/10"
        >
          <h2 className="text-3xl md:text-4xl font-bold text-white mb-3">
            Start Earning
          </h2>
          <p className="text-white/60 mb-8">For property and vehicle owners</p>
          <div>
            <Link
              href="/owners"
              className="inline-block px-8 py-4 bg-white text-[#0A0A0A] font-medium hover:bg-white/90 transition-colors"
            >
              For Owners
            </Link>
          </div>
        </motion.div>

        {/* Right */}
        <motion.div
          initial={{ opacity: 0, x: 40 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.6 }}
          className="flex-1 py-20 px-12 flex flex-col justify-center"
        >
          <h2 className="text-3xl md:text-4xl font-bold text-white mb-3">
            Browse &amp; Book
          </h2>
          <p className="text-white/60 mb-8">Properties, vehicles, experiences</p>
          <div>
            <Link
              href="/book"
              className="inline-block px-8 py-4 border border-white text-white font-medium hover:bg-white hover:text-[#0A0A0A] transition-colors"
            >
              Explore Listings
            </Link>
          </div>
        </motion.div>
      </div>
    </section>
  )
}
