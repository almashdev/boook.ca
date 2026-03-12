"use client"

import { motion } from "framer-motion"
import { Ship, Music, Ticket, Plane, Car, ChefHat, MessageCircle } from "lucide-react"

const experiences = [
  {
    icon: Ship,
    title: "Boat & Yacht Rentals",
    description: "Private charters on Lake Ontario and beyond. Perfect for celebrations or sunset cruises.",
    image: "/images/yacht.jpg",
  },
  {
    icon: Music,
    title: "Nightclub & Lounge Access",
    description: "VIP entry and table reservations at Toronto's most exclusive venues.",
    image: "/images/nightclub.jpg",
  },
  {
    icon: Ticket,
    title: "Event & Festival Tickets",
    description: "Premium access to concerts, sports events, and festivals across the GTA.",
    image: "/images/events.jpg",
  },
  {
    icon: Plane,
    title: "Airport Transfers",
    description: "Seamless luxury transfers to and from Toronto Pearson and Billy Bishop airports.",
    image: "/images/airport.jpg",
  },
  {
    icon: Car,
    title: "Exotic Car Rentals",
    description: "Drive your dream car — from Lamborghinis to Rolls-Royces.",
    image: "/images/exotic-cars.jpg",
  },
  {
    icon: ChefHat,
    title: "Private Chefs & Catering",
    description: "In-home dining experiences crafted by top local chefs.",
    image: "/images/chef.jpg",
  },
]

export default function ConciergePage() {
  return (
    <div className="pt-20">
      {/* Hero Section */}
      <section className="py-24 px-6 bg-background">
        <div className="container mx-auto max-w-4xl text-center">
          <motion.h1
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight text-foreground mb-6"
          >
            Your stay,{" "}
            <span className="text-accent">elevated.</span>
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-xl text-muted-foreground"
          >
            Book the experiences Toronto and beyond have to offer.
          </motion.p>
        </div>
      </section>

      {/* Experience Grid */}
      <section className="py-24 px-6 bg-secondary">
        <div className="container mx-auto">
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {experiences.map((experience, index) => (
              <motion.div
                key={experience.title}
                initial={{ opacity: 0, y: 40 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: index * 0.1 }}
                className="group relative bg-card border border-border overflow-hidden hover:border-accent transition-colors"
              >
                {/* Placeholder Image */}
                <div className="aspect-[4/3] bg-muted relative overflow-hidden">
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A]/80 to-transparent z-10" />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <experience.icon className="w-16 h-16 text-muted-foreground/30" />
                  </div>
                  {/* Hover Content */}
                  <div className="absolute inset-0 z-20 flex items-end p-6 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                    <p className="text-white text-sm">
                      {experience.description}
                    </p>
                  </div>
                </div>
                
                {/* Content */}
                <div className="p-6">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-semibold text-foreground">
                      {experience.title}
                    </h3>
                    <a
                      href="https://wa.me/1234567890"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 text-sm font-medium text-accent hover:underline"
                    >
                      <MessageCircle className="w-4 h-4" />
                      Inquire
                    </a>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Partner Network Note */}
      <section className="py-16 px-6 bg-background">
        <div className="container mx-auto max-w-3xl text-center">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <p className="text-muted-foreground">
              All experiences are arranged through BOOOK directly or via our trusted partner network. 
              Custom requests are welcome — we specialize in making the impossible, possible.
            </p>
          </motion.div>
        </div>
      </section>

      {/* Guest Note */}
      <section className="py-16 px-6 bg-accent">
        <div className="container mx-auto max-w-4xl text-center">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <h3 className="text-2xl md:text-3xl font-bold text-accent-foreground mb-4">
              Staying with us?
            </h3>
            <p className="text-accent-foreground/80">
              Concierge services are available to all BOOOK property guests. 
              Simply reach out via WhatsApp and we will curate your perfect Toronto experience.
            </p>
          </motion.div>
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
              What experience are you looking for?
            </h2>
            <p className="text-lg text-white/60 mb-10">
              Tell us your vision. From intimate dinners to grand celebrations, we make it happen.
            </p>
            <a
              href="https://wa.me/1234567890"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-8 py-4 bg-[#25D366] text-white font-medium hover:bg-[#25D366]/90 transition-colors"
            >
              <MessageCircle className="w-5 h-5" />
              Chat on WhatsApp
            </a>
          </motion.div>
        </div>
      </section>
    </div>
  )
}
