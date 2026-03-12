"use client"

import { motion } from "framer-motion"
import { Home, Car, Sparkles } from "lucide-react"
import Link from "next/link"

const services = [
  {
    icon: Home,
    title: "Property Management",
    description: "Full-service Airbnb and short-term rental management for property owners.",
    href: "/for-owners",
  },
  {
    icon: Car,
    title: "Vehicle Management",
    description: "End-to-end Turo-style vehicle rental management from listing to delivery.",
    href: "/for-vehicles",
  },
  {
    icon: Sparkles,
    title: "Concierge Services",
    description: "Premium experiences for guests including yacht rentals, event access, and more.",
    href: "/concierge",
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
            >
              <Link 
                href={service.href}
                className="group block p-8 border border-border bg-card hover:border-accent transition-colors h-full"
              >
                <service.icon className="w-10 h-10 text-accent mb-6" />
                <h3 className="text-xl font-semibold text-foreground mb-3 group-hover:text-accent transition-colors">
                  {service.title}
                </h3>
                <p className="text-muted-foreground mb-4">
                  {service.description}
                </p>
                <span className="text-sm font-medium text-foreground group-hover:text-accent transition-colors">
                  Learn more &rarr;
                </span>
              </Link>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}
