"use client"

import { motion } from "framer-motion"

const stats = [
  { value: "7+", label: "Years Property Rental" },
  { value: "9+", label: "Years Maintenance" },
  { value: "5+", label: "Years Vehicle Rental" },
  { value: "GTA + USA", label: "Markets Served" },
]

export function SocialProof() {
  return (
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
              <p className="text-sm text-white/60">
                {stat.label}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}
