"use client"

import { motion } from "framer-motion"
import { Star } from "lucide-react"
import { TripleODivider } from "@/components/triple-o-divider"

const testimonials = [
  {
    quote: "BOOOK took over my condo and tripled my Airbnb income in 60 days. I do nothing.",
    author: "Marcus T.",
    role: "Property Owner, Toronto",
    type: "host",
  },
  {
    quote: "My C300 sits less than a week a month now. The income covers my payments.",
    author: "Jennifer L.",
    role: "Vehicle Owner, Mississauga",
    type: "car",
  },
  {
    quote: "Stayed, rented a boat, got club tables — all through one message. Insane experience.",
    author: "David & Sarah K.",
    role: "Guests, Chicago",
    type: "guest",
  },
]

function StarRating() {
  return (
    <div className="flex items-center gap-1 mb-4">
      {[...Array(5)].map((_, i) => (
        <Star key={i} className="w-4 h-4 fill-accent text-accent" />
      ))}
    </div>
  )
}

export function Testimonials() {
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
            What Our Clients Say
          </h2>
        </motion.div>

        {/* Horizontal scroll on desktop, stacked on mobile */}
        <div className="flex overflow-x-auto md:overflow-visible md:grid md:grid-cols-3 gap-6 pb-4 md:pb-0 -mx-6 px-6 md:mx-0 md:px-0 snap-x snap-mandatory md:snap-none">
          {testimonials.map((testimonial, index) => (
            <motion.div
              key={testimonial.author}
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.6, delay: index * 0.1 }}
              className="min-w-[300px] md:min-w-0 snap-center p-8 border border-border bg-card flex flex-col"
            >
              <StarRating />
              <p className="text-foreground leading-relaxed mb-6 flex-1">
                {`"${testimonial.quote}"`}
              </p>
              <div>
                <p className="font-semibold text-foreground">
                  {testimonial.author}
                </p>
                <p className="text-sm text-muted-foreground">
                  {testimonial.role}
                </p>
              </div>
            </motion.div>
          ))}
        </div>

        <TripleODivider className="mt-16" />
      </div>
    </section>
  )
}
