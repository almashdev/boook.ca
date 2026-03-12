"use client"

import { useEffect, useRef, useState, useCallback } from "react"
import { motion, AnimatePresence } from "framer-motion"
import Link from "next/link"

const words = ["night", "stay", "guest", "day", "km", "smile", "experience"]
const TOTAL_STEPS = 8 // 7 words + 1 final BOOOK state

export function HeroAnimation() {
  const containerRef = useRef<HTMLDivElement>(null)
  const [currentStep, setCurrentStep] = useState(0)
  const [showBoook, setShowBoook] = useState(false)
  const [boookPulsed, setBoookPulsed] = useState(false)
  const [isMobile, setIsMobile] = useState(false)
  const [isAnimationComplete, setIsAnimationComplete] = useState(false)
  const gsapInitialized = useRef(false)

  // Check for mobile
  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768)
    checkMobile()
    window.addEventListener("resize", checkMobile)
    return () => window.removeEventListener("resize", checkMobile)
  }, [])

  // Mobile auto-play animation
  useEffect(() => {
    if (!isMobile) return

    let step = 0
    const interval = setInterval(() => {
      step++
      if (step < words.length) {
        setCurrentStep(step)
      } else if (step === words.length) {
        setShowBoook(true)
        setTimeout(() => setBoookPulsed(true), 400)
        setTimeout(() => setIsAnimationComplete(true), 1400)
      } else {
        clearInterval(interval)
      }
    }, 1200)

    return () => clearInterval(interval)
  }, [isMobile])

  // Desktop GSAP ScrollTrigger animation
  useEffect(() => {
    if (isMobile || gsapInitialized.current) return

    const initGsap = async () => {
      const gsapModule = await import("gsap")
      const ScrollTriggerModule = await import("gsap/ScrollTrigger")
      
      const gsap = gsapModule.default
      const ScrollTrigger = ScrollTriggerModule.default
      
      gsap.registerPlugin(ScrollTrigger)
      gsapInitialized.current = true

      const container = containerRef.current
      if (!container) return

      // Create a timeline that we'll control with ScrollTrigger
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: container,
          start: "top top",
          end: "bottom top",
          pin: true,
          scrub: false,
          snap: {
            snapTo: 1 / TOTAL_STEPS,
            duration: { min: 0.2, max: 0.4 },
            ease: "power2.out"
          },
          onUpdate: (self) => {
            const progress = self.progress
            const step = Math.min(Math.floor(progress * TOTAL_STEPS), TOTAL_STEPS - 1)
            
            if (step < words.length) {
              setCurrentStep(step)
              setShowBoook(false)
            } else {
              setShowBoook(true)
              setTimeout(() => setBoookPulsed(true), 400)
              setTimeout(() => setIsAnimationComplete(true), 1400)
            }
          }
        }
      })

      return () => {
        tl.kill()
        ScrollTrigger.getAll().forEach((st) => st.kill())
      }
    }

    initGsap()
  }, [isMobile])

  const currentWordIndex = Math.min(currentStep, words.length - 1)
  const prevWordIndex = currentWordIndex > 0 ? currentWordIndex - 1 : null
  const nextWordIndex = currentWordIndex < words.length - 1 ? currentWordIndex + 1 : null

  return (
    <div 
      ref={containerRef} 
      className={`relative ${isMobile ? "h-screen" : "h-[400vh]"}`}
    >
      <div className="sticky top-0 h-screen flex items-center justify-center overflow-hidden bg-[#0A0A0A]">
        {/* Word Animation Content */}
        <AnimatePresence mode="wait">
          {!showBoook ? (
            <motion.div
              key="words"
              initial={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.4 }}
              className="flex flex-col md:flex-row items-center justify-center w-full px-6"
            >
              {/* Left column - Static text */}
              <div className="md:w-[55%] flex justify-center md:justify-end md:pr-4">
                <h1 className="text-5xl md:text-7xl lg:text-[96px] font-bold text-white text-center md:text-right leading-tight">
                  Book an extra
                </h1>
              </div>

              {/* Right column - Word wheel */}
              <div className="md:w-[45%] flex justify-center md:justify-start md:pl-4 h-48 md:h-64 relative overflow-hidden">
                <div className="relative flex flex-col items-center md:items-start justify-center">
                  {/* Previous word */}
                  <motion.div
                    key={`prev-${prevWordIndex}`}
                    className="absolute -top-16 md:-top-20"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ 
                      opacity: prevWordIndex !== null ? 0.3 : 0,
                      y: 0,
                      filter: "blur(1px)"
                    }}
                    transition={{ duration: 0.15, ease: [0.25, 0.1, 0.25, 1] }}
                  >
                    <span className="text-4xl md:text-6xl lg:text-[72px] font-bold text-white">
                      {prevWordIndex !== null ? words[prevWordIndex] : ""}
                    </span>
                  </motion.div>

                  {/* Current word */}
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={`current-${currentWordIndex}`}
                      initial={{ y: 60, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      exit={{ y: -60, opacity: 0 }}
                      transition={{ 
                        duration: 0.15,
                        ease: [0.25, 0.1, 0.25, 1] // Fast ease-out deceleration
                      }}
                    >
                      <span className="text-5xl md:text-7xl lg:text-[96px] font-bold text-white">
                        {words[currentWordIndex]}
                      </span>
                    </motion.div>
                  </AnimatePresence>

                  {/* Next word */}
                  <motion.div
                    key={`next-${nextWordIndex}`}
                    className="absolute top-16 md:top-20"
                    initial={{ opacity: 0, y: -20 }}
                    animate={{ 
                      opacity: nextWordIndex !== null ? 0.3 : 0,
                      y: 0,
                      filter: "blur(1px)"
                    }}
                    transition={{ duration: 0.15, ease: [0.25, 0.1, 0.25, 1] }}
                  >
                    <span className="text-4xl md:text-6xl lg:text-[72px] font-bold text-white">
                      {nextWordIndex !== null ? words[nextWordIndex] : ""}
                    </span>
                  </motion.div>
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="boook"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.4 }}
              className="flex flex-col items-center justify-center"
            >
              <h1 className="text-6xl md:text-8xl lg:text-[160px] font-bold text-white flex items-center">
                <span>BO</span>
                <motion.span
                  animate={boookPulsed ? {
                    scale: [1, 1.08, 1],
                  } : {}}
                  transition={{ duration: 0.8, ease: "easeOut" }}
                  className="relative inline-block"
                  style={{
                    textShadow: boookPulsed 
                      ? "0 0 30px rgba(201, 168, 76, 0.15), 0 0 60px rgba(201, 168, 76, 0.1)" 
                      : "none"
                  }}
                >
                  <span className="text-[#C9A84C]">O</span>
                </motion.span>
                <span>OK</span>
              </h1>

              {/* CTAs appear after animation */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: isAnimationComplete ? 1 : 0, y: isAnimationComplete ? 0 : 20 }}
                transition={{ duration: 0.5, delay: 0.2 }}
                className="flex flex-col sm:flex-row gap-4 mt-12"
              >
                <Link 
                  href="/owners"
                  className="px-8 py-4 bg-white text-[#0A0A0A] font-medium hover:bg-white/90 transition-colors text-center"
                >
                  Start Earning
                </Link>
                <Link 
                  href="/book"
                  className="px-8 py-4 border border-white text-white font-medium hover:bg-white hover:text-[#0A0A0A] transition-colors text-center"
                >
                  Browse & Book
                </Link>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Scroll Indicator - only show at start */}
        {!isMobile && currentStep === 0 && !showBoook && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ delay: 1 }}
            className="absolute bottom-12 left-1/2 -translate-x-1/2"
          >
            <div className="flex flex-col items-center gap-2">
              <span className="text-sm text-white/60">Scroll to explore</span>
              <motion.div
                animate={{ y: [0, 8, 0] }}
                transition={{ duration: 1.5, repeat: Infinity }}
                className="w-6 h-10 border-2 border-white/20 rounded-full flex justify-center pt-2"
              >
                <motion.div className="w-1 h-2 bg-white/40 rounded-full" />
              </motion.div>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  )
}
