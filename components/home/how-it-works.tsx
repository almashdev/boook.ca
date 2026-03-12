"use client"

import { motion } from "framer-motion"
import { TripleODivider } from "@/components/triple-o-divider"

const steps = [
  {
    number: "1",
    title: "You List",
    description: "Share your property or vehicle with us",
  },
  {
    number: "2",
    title: "We Manage",
    description: "We handle everything. Guests, logistics, maintenance.",
  },
  {
    number: "3",
    title: "You Earn",
    description: "Receive monthly payouts and reporting.",
  },
]

export function HowItWorks() {
  return (
    <section className="py-24 px-6 bg-[#0A0A0A]">
      <div className="container mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.6 }}
          className="text-center mb-16"
        >
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-white mb-4">
            How It Works
          </h2>
        </motion.div>

        <div className="grid md:grid-cols-3 gap-12 max-w-4xl mx-auto">
          {steps.map((step, index) => (
            <motion.div
              key={step.number}
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.6, delay: index * 0.15 }}
              className="text-center"
            >
              <span className="text-7xl md:text-8xl font-bold text-white/10 block mb-4">
                {step.number}
              </span>
              <h3 className="text-2xl font-semibold text-white mb-4">
                {step.title}
              </h3>
              <p className="text-white/60 leading-relaxed">
                {step.description}
              </p>
            </motion.div>
          ))}
        </div>

        <TripleODivider variant="dark" className="mt-16" />
      </div>
    </section>
  )
}
