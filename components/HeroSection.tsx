"use client"

import { useEffect, useRef, useState } from "react"
import gsap from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"

gsap.registerPlugin(ScrollTrigger)

const WORDS = ["night", "stay", "guest", "day", "km", "smile", "experience"]

export function HeroSection() {
  const containerRef = useRef<HTMLDivElement>(null)
  const stickyRef = useRef<HTMLDivElement>(null)
  const wordWheelRef = useRef<HTMLDivElement>(null)
  const leftColRef = useRef<HTMLDivElement>(null)
  const rightColRef = useRef<HTMLDivElement>(null)
  const boookRef = useRef<HTMLDivElement>(null)
  const thirdORef = useRef<HTMLSpanElement>(null)
  const wordRefs = useRef<(HTMLSpanElement | null)[]>([])

  const [isMobile, setIsMobile] = useState(false)
  const [activeWord, setActiveWord] = useState(0)
  const mobileTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const mobileIndexRef = useRef(0)

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768)
    checkMobile()
    window.addEventListener("resize", checkMobile)
    return () => window.removeEventListener("resize", checkMobile)
  }, [])

  // Apply styles for a given active word index
  const applyWordStyles = (index: number) => {
    wordRefs.current.forEach((el, i) => {
      if (!el) return
      const diff = i - index
      if (diff === 0) {
        gsap.to(el, { opacity: 1, fontSize: "96px", filter: "blur(0px)", duration: 0.25, ease: "power3.out" })
      } else if (diff === -1 || diff === 1) {
        gsap.to(el, { opacity: 0.3, fontSize: "72px", filter: "blur(1px)", duration: 0.25, ease: "power3.out" })
      } else {
        gsap.to(el, { opacity: 0, fontSize: "72px", filter: "blur(1px)", duration: 0.15 })
      }
    })
  }

  // Desktop GSAP ScrollTrigger setup
  useEffect(() => {
    if (isMobile) return
    const container = containerRef.current
    const sticky = stickyRef.current
    const boook = boookRef.current
    const thirdO = thirdORef.current
    const leftCol = leftColRef.current
    const rightCol = rightColRef.current
    if (!container || !sticky || !boook || !thirdO || !leftCol || !rightCol) return

    // Init word styles
    wordRefs.current.forEach((el, i) => {
      if (!el) return
      if (i === 0) {
        gsap.set(el, { opacity: 1, fontSize: "96px", filter: "blur(0px)" })
      } else if (i === 1) {
        gsap.set(el, { opacity: 0.3, fontSize: "72px", filter: "blur(1px)" })
      } else {
        gsap.set(el, { opacity: 0, fontSize: "72px", filter: "blur(1px)" })
      }
    })

    gsap.set(boook, { opacity: 0 })

    const totalSteps = WORDS.length + 1 // 7 word steps + 1 reveal step
    const scrollHeight = totalSteps * window.innerHeight

    // Pin the sticky element
    const st = ScrollTrigger.create({
      trigger: container,
      start: "top top",
      end: `+=${scrollHeight}`,
      pin: sticky,
      pinSpacing: true,
      scrub: false,
      snap: {
        snapTo: (progress) => {
          const step = Math.round(progress * totalSteps) / totalSteps
          return step
        },
        duration: { min: 0.2, max: 0.5 },
        ease: "power3.out",
      },
      onUpdate: (self) => {
        const rawStep = self.progress * totalSteps
        const step = Math.round(rawStep)
        const wordIndex = Math.min(step, WORDS.length - 1)

        if (step < WORDS.length) {
          applyWordStyles(wordIndex)
          setActiveWord(wordIndex)
          // Show columns, hide boook
          gsap.to([leftCol, rightCol], { opacity: 1, duration: 0.3 })
          gsap.to(boook, { opacity: 0, duration: 0.2 })
        } else {
          // Reveal step — fade out columns, fade in BOOOK
          gsap.to([leftCol, rightCol], { opacity: 0, duration: 0.4 })
          gsap.to(boook, { opacity: 1, duration: 0.4 })
          // Pulse third O
          gsap.to(thirdO, {
            scale: 1.08,
            duration: 0.4,
            ease: "power2.out",
            yoyo: true,
            repeat: 1,
          })
        }
      },
    })

    return () => {
      st.kill()
    }
  }, [isMobile])

  // Mobile: auto-play sequence
  useEffect(() => {
    if (!isMobile) return
    mobileIndexRef.current = 0
    setActiveWord(0)

    const advance = () => {
      const next = mobileIndexRef.current + 1
      if (next < WORDS.length) {
        mobileIndexRef.current = next
        setActiveWord(next)
        mobileTimerRef.current = setTimeout(advance, 1200)
      } else {
        // Show BOOOK reveal after last word
        mobileTimerRef.current = setTimeout(() => {
          setActiveWord(WORDS.length) // special "reveal" index
        }, 1200)
      }
    }

    mobileTimerRef.current = setTimeout(advance, 1200)
    return () => {
      if (mobileTimerRef.current) clearTimeout(mobileTimerRef.current)
    }
  }, [isMobile])

  const isReveal = isMobile && activeWord >= WORDS.length

  return (
    <div
      ref={containerRef}
      style={{ height: isMobile ? "100vh" : `${(WORDS.length + 2) * 100}vh` }}
    >
      <div
        ref={stickyRef}
        className="top-0 h-screen flex items-center justify-center overflow-hidden"
        style={{
          backgroundColor: "#0A0A0A",
          position: isMobile ? "relative" : "sticky",
        }}
      >
        {/* Two-column layout */}
        <div
          ref={leftColRef}
          className="absolute inset-0 flex items-center pl-8 md:pl-16 lg:pl-24"
          style={{
            width: "55%",
            opacity: isReveal ? 0 : 1,
            transition: "opacity 0.4s ease",
          }}
        >
          <h1
            className="font-bold text-white text-left leading-none"
            style={{
              fontSize: "clamp(48px, 8vw, 96px)",
            }}
          >
            Book an extra
          </h1>
        </div>

        {/* Right column — word wheel */}
        <div
          ref={rightColRef}
          className="absolute right-0 flex flex-col items-start justify-center pr-8 md:pr-16 lg:pr-24"
          style={{
            width: "45%",
            height: "100%",
            opacity: isReveal ? 0 : 1,
            transition: "opacity 0.4s ease",
          }}
        >
          <div
            ref={wordWheelRef}
            className="flex flex-col items-start"
            style={{ gap: "8px" }}
          >
            {WORDS.map((word, i) => (
              <span
                key={word}
                ref={(el) => { wordRefs.current[i] = el }}
                className="font-bold text-white leading-none block"
                style={{
                  // Mobile: use CSS transitions instead of GSAP
                  fontSize: isMobile
                    ? i === Math.min(activeWord, WORDS.length - 1)
                      ? "clamp(48px, 8vw, 96px)"
                      : "clamp(36px, 6vw, 72px)"
                    : "72px",
                  opacity: isMobile
                    ? i === Math.min(activeWord, WORDS.length - 1)
                      ? 1
                      : Math.abs(i - Math.min(activeWord, WORDS.length - 1)) === 1
                      ? 0.3
                      : 0
                    : 0,
                  filter: isMobile
                    ? i === Math.min(activeWord, WORDS.length - 1)
                      ? "blur(0px)"
                      : "blur(1px)"
                    : "blur(1px)",
                  transition: "opacity 0.3s ease-out, font-size 0.3s ease-out, filter 0.3s ease-out",
                }}
              >
                {word}
              </span>
            ))}
          </div>
        </div>

        {/* BOOOK Reveal */}
        <div
          ref={boookRef}
          className="absolute inset-0 flex items-center justify-center"
          style={{
            opacity: isMobile ? (isReveal ? 1 : 0) : 0,
            transition: "opacity 0.4s ease",
          }}
        >
          <h1
            className="font-bold text-white leading-none"
            style={{ fontSize: "clamp(80px, 12vw, 160px)" }}
          >
            BO
            <span
              ref={thirdORef}
              style={{
                color: "#FFFFFF",
                display: "inline-block",
                textShadow: "0 0 40px rgba(201, 168, 76, 0.15)",
              }}
            >
              O
            </span>
            OK
          </h1>
        </div>
      </div>
    </div>
  )
}
