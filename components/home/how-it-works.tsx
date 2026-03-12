"use client"

import { motion } from "framer-motion"

const steps = [
  {
    number: "01",
    title: "List",
    description: "Share your property or vehicle details with us. We handle the rest — photography, listing optimization, and pricing strategy.",
  },
  {
    number: "02",
    title: "We Manage",
    description: "Our team takes care of everything: guest communication, turnovers, maintenance, and 24/7 support.",
  },
  {
    number: "03",
    title: "You Earn",
    description: "Sit back and receive your monthly payouts. Track performance through transparent reporting.",
  },
]

export function HowItWorks() {
  return (
    <section className="py-24 px-6 bg-secondary">
      <div className="container mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.6 }}
          className="text-center mb-16"
        >
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-foreground mb-4">
            How It Works
          </h2>
          <p className="text-lg text-muted-foreground">
            Simple, transparent, and hassle-free
          </p>
        </motion.div>

        <div className="grid md:grid-cols-3 gap-12">
          {steps.map((step, index) => (
            <motion.div
              key={step.number}
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.6, delay: index * 0.15 }}
              className="relative"
            >
              <span className="text-7xl font-bold text-foreground/10 absolute -top-4 -left-2">
                {step.number}
              </span>
              <div className="relative pt-8">
                <h3 className="text-2xl font-semibold text-foreground mb-4">
                  {step.title}
                </h3>
                <p className="text-muted-foreground leading-relaxed">
                  {step.description}
                </p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}
