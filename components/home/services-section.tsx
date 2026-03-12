"use client"

import { motion } from "framer-motion"
import { Home, Car, Sparkles } from "lucide-react"
import { TripleODivider } from "@/components/triple-o-divider"

const services = [
  {
    icon: Home,
    title: "Property Management",
    description: "Full-service Airbnb management. Listing to payout.",
  },
  {
    icon: Car,
    title: "Vehicle Management",
    description: "Turo-style operations. Your car earns while it sits.",
  },
  {
    icon: Sparkles,
    title: "Concierge Services",
    description: "Premium experiences for your guests.",
  },
]

export function ServicesSection() {
  return (
    <section className="py-24 px-6 bg-background">
      <div className="container mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.6 }}
          className="text-center mb-16"
        >
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-foreground mb-4">
            What We Do
          </h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Comprehensive management services for properties, vehicles, and guest experiences.
          </p>
        </motion.div>

        <div className="grid md:grid-cols-3 gap-8">
          {services.map((service, index) => (
            <motion.div
              key={service.title}
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.6, delay: index * 0.1 }}
              className="p-8 border border-border bg-card text-center"
            >
              <service.icon className="w-10 h-10 text-accent mb-6 mx-auto" />
              <h3 className="text-xl font-semibold text-foreground mb-3">
                {service.title}
              </h3>
              <p className="text-muted-foreground">
                {service.description}
              </p>
            </motion.div>
          ))}
        </div>

        <TripleODivider className="mt-16" />
      </div>
    </section>
  )
}
