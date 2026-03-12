"use client"

import { motion } from "framer-motion"

const marqueeText = "7+ Years Property Rental  ·  9+ Years Maintenance  ·  5+ Years Vehicle Rental  ·  GTA + USA Markets  ·  "

export function SocialProof() {
  // Repeat the text 4 times for seamless loop
  const repeatedText = marqueeText.repeat(4)

  return (
    <section className="py-8 bg-[#0A0A0A] overflow-hidden">
      <div className="relative">
        <motion.div
          animate={{ x: [0, -50 * marqueeText.length] }}
          transition={{
            x: {
              repeat: Infinity,
              repeatType: "loop",
              duration: 30,
              ease: "linear",
            },
          }}
          className="flex whitespace-nowrap"
        >
          <span className="text-sm md:text-base text-white/60 font-medium tracking-wider">
            {repeatedText}
          </span>
          <span className="text-sm md:text-base text-white/60 font-medium tracking-wider">
            {repeatedText}
          </span>
        </motion.div>
      </div>
    </section>
  )
}
