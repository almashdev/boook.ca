"use client"

import { useEffect, useRef, useState } from "react"
import gsap from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger)
}

// Last word "o" triggers the BOOOK merge reveal
const WORDS = ["night", "stay", "guest", "day", "km", "smile", "o"]
const SLOT_H = 120

export function HeroSection() {
  const containerRef = useRef<HTMLDivElement>(null)
  const stickyRef = useRef<HTMLDivElement>(null)
  const reelRef = useRef<HTMLDivElement>(null)
  const leftColRef = useRef<HTMLDivElement>(null)
  const rightColRef = useRef<HTMLDivElement>(null)
  const bookWordRef = useRef<HTMLSpanElement>(null)  // the word "book" itself
  const subtextRef = useRef<HTMLDivElement>(null)    // "with an extra"
  const boookRevealRef = useRef<HTMLDivElement>(null)
  const thirdORef = useRef<HTMLSpanElement>(null)
  const scrollIndicatorRef = useRef<HTMLDivElement>(null)

  const [isMobile, setIsMobile] = useState(false)
  const [mobileStep, setMobileStep] = useState(0)

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768)
    check()
    window.addEventListener("resize", check)
    return () => window.removeEventListener("resize", check)
  }, [])

  // Mobile auto-play
  useEffect(() => {
    if (!isMobile) return
    setMobileStep(0)
    let step = 0
    const id = setInterval(() => {
      step++
      setMobileStep(step)
      if (step >= WORDS.length) clearInterval(id)
    }, 1200)
    return () => clearInterval(id)
  }, [isMobile])

  // Desktop GSAP ScrollTrigger
  useEffect(() => {
    if (isMobile) return

    const container = containerRef.current
    const sticky = stickyRef.current
    const reel = reelRef.current
    const leftCol = leftColRef.current
    const rightCol = rightColRef.current
    const bookWord = bookWordRef.current
    const subtext = subtextRef.current
    const boookReveal = boookRevealRef.current
    const thirdO = thirdORef.current
    const indicator = scrollIndicatorRef.current
    if (!container || !sticky || !reel || !leftCol || !rightCol || !bookWord || !subtext || !boookReveal || !thirdO) return

    // Total snaps = words.length + 1 (the last "o" snap triggers the merge)
    const TOTAL = WORDS.length + 1 // 8 steps
    gsap.set(reel, { y: SLOT_H }) // center word[0] in middle slot
    gsap.set(boookReveal, { opacity: 0, display: "none" })

    const styleSlots = (activeIdx: number) => {
      const slots = reel.querySelectorAll<HTMLDivElement>("[data-slot]")
      slots.forEach((slot, i) => {
        const diff = i - activeIdx
        if (diff === 0) {
          gsap.to(slot, { opacity: 1, fontSize: "clamp(1.5rem, 4.5vw, 6rem)", filter: "blur(0px)", duration: 0.25, ease: "power3.out" })
        } else if (Math.abs(diff) === 1) {
          gsap.to(slot, { opacity: 0.3, fontSize: "clamp(1rem, 3.3vw, 4.5rem)", filter: "blur(1px)", duration: 0.25, ease: "power3.out" })
        } else {
          gsap.to(slot, { opacity: 0, duration: 0.15 })
        }
      })
    }

    styleSlots(0)
    let prevStep = -1

    const triggerMerge = () => {
      const tl = gsap.timeline()

      // 1. "with an extra" fades out
      tl.to(subtext, { opacity: 0, y: -8, duration: 0.3, ease: "power2.in" })

      // 2. "book" word grows and slides toward center-right to merge with the "o"
      tl.to(bookWord, {
        scale: 2.5,
        x: "30vw",
        opacity: 0,
        duration: 0.55,
        ease: "power3.in",
      }, 0.15)

      // 3. Right col (the "o") pulses gold then fades
      tl.to(rightCol, { opacity: 0, duration: 0.35, ease: "power2.in" }, 0.25)

      // 4. "BOOOK" reveal fades in from center
      tl.call(() => {
        boookReveal.style.display = "flex"
      }, [], 0.45)
      tl.fromTo(
        boookReveal,
        { opacity: 0, scale: 0.85 },
        { opacity: 1, scale: 1, duration: 0.5, ease: "power3.out" },
        0.5
      )

      // 5. Third O pulses gold glow
      tl.to(thirdO, {
        scale: 1.08,
        textShadow: "0 0 40px rgba(201,168,76,0.5)",
        duration: 0.4,
        ease: "power2.out",
      }, 0.75)
      tl.to(thirdO, {
        scale: 1,
        textShadow: "0 0 0px rgba(201,168,76,0)",
        duration: 0.4,
        ease: "power2.in",
      }, 1.15)
    }

    const st = ScrollTrigger.create({
      trigger: container,
      start: "top top",
      end: `+=${TOTAL * window.innerHeight}`,
      pin: sticky,
      pinSpacing: true,
      snap: { snapTo: 1 / TOTAL, duration: { min: 0.2, max: 0.5 }, ease: "power3.out" },
      onUpdate: (self) => {
        const step = Math.min(Math.round(self.progress * TOTAL), TOTAL - 1)
        if (step === prevStep) return
        prevStep = step

        if (step < WORDS.length) {
          // Reset reveal state if scrolling back
          if (boookReveal.style.display !== "none") {
            gsap.to(boookReveal, { opacity: 0, duration: 0.2, onComplete: () => { boookReveal.style.display = "none" } })
            gsap.to([leftCol, rightCol], { opacity: 1, duration: 0.3 })
            gsap.set(bookWord, { clearProps: "all" })
            gsap.set(subtext, { clearProps: "all" })
          }
          gsap.to(reel, { y: SLOT_H * (1 - step), duration: 0.45, ease: "power3.out" })
          styleSlots(step)
          if (step > 0 && indicator) gsap.to(indicator, { opacity: 0, duration: 0.3 })
        } else {
          // BOOOK merge step
          triggerMerge()
        }
      },
    })

    return () => { st.kill() }
  }, [isMobile])

  const mobileWordIdx = Math.min(mobileStep, WORDS.length - 1)
  const showBoook = mobileStep >= WORDS.length

  const getMobileSlotStyle = (i: number) => {
    const diff = i - mobileWordIdx
    if (diff === 0) return { opacity: 1, fontSize: "clamp(3rem,8vw,6rem)", filter: "blur(0px)" }
    if (Math.abs(diff) === 1) return { opacity: 0.3, fontSize: "clamp(2.25rem,6vw,4.5rem)", filter: "blur(1px)" }
    return { opacity: 0, fontSize: "clamp(2.25rem,6vw,4.5rem)", filter: "blur(1px)" }
  }

  return (
    <div
      ref={containerRef}
      style={{ height: isMobile ? "100vh" : `${(WORDS.length + 2) * 100}vh` }}
    >
      <div
        ref={stickyRef}
        className="w-full overflow-hidden"
        style={{
          height: "100vh",
          backgroundColor: "#0A0A0A",
          position: isMobile ? "relative" : "sticky",
          top: 0,
        }}
      >
        {/* ── Left column: "book" + "with an extra" ─────── */}
        <div
          ref={leftColRef}
          className="absolute inset-y-0 left-0 flex items-center pl-8 md:pl-16 lg:pl-24"
          style={{
            width: "55%",
            opacity: isMobile && showBoook ? 0 : 1,
            transition: isMobile ? "opacity 0.4s ease" : undefined,
          }}
        >
          <div className="flex items-baseline gap-4 whitespace-nowrap">
          {/* "book" — the word that will animate into BOOOK */}
          <span
            ref={bookWordRef}
            className="font-bold text-white leading-none inline-block"
            style={{
              fontSize: "clamp(1.5rem, 4.5vw, 6rem)",
              transformOrigin: "left center",
            }}
          >
            book
          </span>

          {/* "with an extra" — fades out during merge */}
          <span
            ref={subtextRef}
            className="font-bold text-white leading-none"
            style={{ fontSize: "clamp(1.5rem, 4.5vw, 6rem)" }}
          >
            with an extra
          </span>
          </div>
        </div>

        {/* ── Right column: word wheel ─────────────────── */}
        <div
          ref={rightColRef}
          className="absolute inset-y-0 right-0 flex items-center justify-start pr-8 md:pr-16 lg:pr-24"
          style={{
            left: "55%",
            overflow: "hidden",
            opacity: isMobile && showBoook ? 0 : 1,
            transition: isMobile ? "opacity 0.4s ease" : undefined,
          }}
        >
          {/* 3-slot clip window */}
          <div style={{ height: `${SLOT_H * 3}px`, overflow: "hidden" }}>
            <div
              ref={reelRef}
              style={{
                display: "flex",
                flexDirection: "column",
                transform: isMobile
                  ? `translateY(${(-mobileWordIdx + 1) * SLOT_H}px)`
                  : `translateY(${SLOT_H}px)`,
                transition: isMobile ? "transform 0.45s cubic-bezier(0.22,1,0.36,1)" : undefined,
                willChange: "transform",
              }}
            >
              {WORDS.map((word, i) => {
                const isGoldO = word === "o"
                const style = isMobile ? getMobileSlotStyle(i) : {
                  opacity: i === 0 ? 1 : 0.3,
                  fontSize: i === 0 ? "clamp(1.5rem, 4.5vw, 6rem)" : "clamp(1rem, 3.3vw, 4.5rem)",
                  filter: i === 0 ? "blur(0px)" : "blur(1px)",
                }
                return (
                  <div
                    key={`${word}-${i}`}
                    data-slot={i}
                    className="font-bold leading-none flex items-center"
                    style={{
                      height: `${SLOT_H}px`,
                      fontSize: style.fontSize,
                      opacity: style.opacity,
                      filter: style.filter,
                      color: isGoldO ? "#C9A84C" : "#FFFFFF",
                      transition: isMobile
                        ? "opacity 0.3s ease, font-size 0.3s ease, filter 0.3s ease"
                        : undefined,
                    }}
                  >
                    {word}
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        {/* ── BOOOK centered reveal ────────────────────── */}
        <div
          ref={boookRevealRef}
          className="absolute inset-0 items-center justify-center"
          style={{
            display: isMobile ? (showBoook ? "flex" : "none") : "none",
            opacity: isMobile && showBoook ? 1 : 0,
            transition: "opacity 0.4s ease",
          }}
        >
          <h1
            className="font-bold text-white leading-none text-center"
            style={{ fontSize: "clamp(5rem,10vw,10rem)" }}
          >
            BOO
            <span
              ref={thirdORef}
              style={{ display: "inline-block", color: "#C9A84C" }}
            >
              O
            </span>
            K
          </h1>
        </div>

        {/* ── Scroll indicator ─────────────────────────── */}
        {!isMobile && (
          <div
            ref={scrollIndicatorRef}
            className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2"
          >
            <span className="text-white/40 text-xs tracking-widest uppercase">Scroll to explore</span>
            <div
              style={{
                width: 1,
                height: 40,
                background: "rgba(255,255,255,0.2)",
                animation: "scrollPulse 1.5s ease-in-out infinite",
              }}
            />
            <style>{`@keyframes scrollPulse{0%,100%{opacity:.2}50%{opacity:.8}}`}</style>
          </div>
        )}
      </div>
    </div>
  )
}
