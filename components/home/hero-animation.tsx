"use client"

import { useEffect, useRef, useState } from "react"
import { motion, useScroll, useTransform, AnimatePresence } from "framer-motion"
import Link from "next/link"

const cyclingWords = ["night", "stay", "guest", "day", "km", "smile", "experience"]

export function HeroAnimation() {
  const containerRef = useRef<HTMLDivElement>(null)
  const [currentWordIndex, setCurrentWordIndex] = useState(0)
  const [isComplete, setIsComplete] = useState(false)
  
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end start"]
  })

  // Map scroll progress to word index
  const wordProgress = useTransform(scrollYProgress, [0, 0.4], [0, cyclingWords.length])

  // Opacity for the cycling text
  const cyclingOpacity = useTransform(scrollYProgress, [0.38, 0.48], [1, 0])

  // Opacity and scale for the final BOOOK reveal
  const boookOpacity = useTransform(scrollYProgress, [0.44, 0.6], [0, 1])
  const boookScale = useTransform(scrollYProgress, [0.44, 0.6], [0.8, 1])

  // Third O glow effect
  const thirdOGlow = useTransform(scrollYProgress, [0.58, 0.85], [0, 1])

  useEffect(() => {
    const unsubscribe = wordProgress.on("change", (latest) => {
      const index = Math.min(Math.floor(latest), cyclingWords.length - 1)
      setCurrentWordIndex(Math.max(0, index))
      setIsComplete(latest >= cyclingWords.length - 0.5)
    })
    return unsubscribe
  }, [wordProgress])

  return (
    <div ref={containerRef} className="relative h-[400vh]">
      <div className="sticky top-0 h-screen flex flex-col items-center justify-center overflow-hidden bg-background">
        {/* Cycling Text */}
        <motion.div 
          style={{ opacity: cyclingOpacity }}
          className="absolute inset-0 flex flex-col items-center justify-center"
        >
          <div className="flex items-end justify-center px-4">
            <h1 className="text-5xl md:text-7xl lg:text-8xl font-bold tracking-tight text-foreground leading-none whitespace-nowrap">
              Book an extra&nbsp;
            </h1>
            <div className="overflow-hidden h-[3rem] md:h-[4.5rem] lg:h-[6rem]">
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentWordIndex}
                  initial={{ y: '100%' }}
                  animate={{ y: 0 }}
                  exit={{ y: '-100%' }}
                  transition={{ duration: 0.25, ease: "easeOut" }}
                  className="text-5xl md:text-7xl lg:text-8xl font-bold tracking-tight text-accent leading-none whitespace-nowrap"
                >
                  {cyclingWords[currentWordIndex]}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </motion.div>

        {/* Final BOOOK Reveal */}
        <motion.div 
          style={{ opacity: boookOpacity, scale: boookScale }}
          className="absolute inset-0 flex flex-col items-center justify-center"
        >
          <h1 className="text-6xl md:text-8xl lg:text-9xl font-bold tracking-tight text-foreground flex items-center">
            <span>BO</span>
            <motion.span
              style={{ 
                textShadow: useTransform(thirdOGlow, (v) => `0 0 ${v * 30}px var(--gold)`)
              }}
              className="text-accent inline-block"
            >
              O
            </motion.span>
            <span>OK</span>
          </h1>
          <motion.p 
            style={{ opacity: thirdOGlow }}
            className="mt-6 text-lg md:text-xl text-muted-foreground"
          >
            Book with more
          </motion.p>
        </motion.div>

        {/* Scroll Indicator */}
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1 }}
          style={{ opacity: useTransform(scrollYProgress, [0, 0.1], [1, 0]) }}
          className="absolute bottom-12 left-1/2 -translate-x-1/2"
        >
          <div className="flex flex-col items-center gap-2">
            <span className="text-sm text-muted-foreground">Scroll to explore</span>
            <motion.div
              animate={{ y: [0, 8, 0] }}
              transition={{ duration: 1.5, repeat: Infinity }}
              className="w-6 h-10 border-2 border-foreground/20 rounded-full flex justify-center pt-2"
            >
              <motion.div className="w-1 h-2 bg-foreground/40 rounded-full" />
            </motion.div>
          </div>
        </motion.div>

        {/* Dual CTAs - Appear after animation completes */}
        <motion.div 
          style={{ opacity: thirdOGlow }}
          className="absolute bottom-24 left-1/2 -translate-x-1/2 flex flex-col sm:flex-row gap-4"
        >
          <Link 
            href="/for-owners"
            className="px-8 py-4 bg-foreground text-background font-medium hover:bg-foreground/90 transition-colors text-center"
          >
            {"I'm an Owner"}
          </Link>
          <Link 
            href="/concierge"
            className="px-8 py-4 border border-foreground text-foreground font-medium hover:bg-foreground hover:text-background transition-colors text-center"
          >
            {"I'm a Traveler"}
          </Link>
        </motion.div>
      </div>
    </div>
  )
}
