"use client"

import { motion } from "framer-motion"
import Link from "next/link"

export function CTABanner() {
  return (
    <section className="py-24 px-6 bg-[#0A0A0A]">
      <div className="container mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.6 }}
          className="text-center"
        >
          <h2 className="text-3xl md:text-5xl font-bold tracking-tight text-white mb-6">
            Ready to get started?
          </h2>
          <p className="text-lg text-white/60 mb-10 max-w-2xl mx-auto">
            Whether you want to earn from your property or vehicle, or book an unforgettable experience — we are here to help.
          </p>
          
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link 
              href="/for-owners"
              className="px-8 py-4 bg-white text-[#0A0A0A] font-medium hover:bg-white/90 transition-colors"
            >
              Start Earning
            </Link>
            <Link 
              href="/concierge"
              className="px-8 py-4 border border-white text-white font-medium hover:bg-white hover:text-[#0A0A0A] transition-colors"
            >
              Book an Experience
            </Link>
          </div>
          
          {/* Triple O Motif */}
          <div className="flex justify-center mt-16 gap-3">
            <div className="w-3 h-3 rounded-full border border-white/30" />
            <div className="w-3 h-3 rounded-full border border-white/30" />
            <motion.div 
              animate={{ scale: [1, 1.2, 1] }}
              transition={{ duration: 2, repeat: Infinity }}
              className="w-3 h-3 rounded-full bg-[#C9A84C]" 
            />
          </div>
        </motion.div>
      </div>
    </section>
  )
}
