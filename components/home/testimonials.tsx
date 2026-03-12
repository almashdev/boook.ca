"use client"

import { motion } from "framer-motion"
import { Quote } from "lucide-react"

const testimonials = [
  {
    quote: "BOOOK transformed my rental property into a consistent income stream. Their attention to detail and guest management is exceptional.",
    author: "Sarah M.",
    role: "Property Owner, Toronto",
    type: "host",
  },
  {
    quote: "My Tesla was sitting in the driveway most days. Now it earns me over $1,500 a month with zero effort on my part.",
    author: "Michael R.",
    role: "Vehicle Owner, Mississauga",
    type: "car",
  },
  {
    quote: "The concierge service made our anniversary trip unforgettable. From the yacht rental to the private dinner — everything was perfect.",
    author: "Jennifer & David K.",
    role: "Guests, Chicago",
    type: "guest",
  },
]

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
          <p className="text-lg text-muted-foreground">
            Real stories from property owners, vehicle owners, and guests
          </p>
        </motion.div>

        <div className="grid md:grid-cols-3 gap-8">
          {testimonials.map((testimonial, index) => (
            <motion.div
              key={testimonial.author}
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.6, delay: index * 0.1 }}
              className="p-8 border border-border bg-card"
            >
              <Quote className="w-8 h-8 text-accent mb-6" />
              <p className="text-foreground leading-relaxed mb-6">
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
      </div>
    </section>
  )
}
