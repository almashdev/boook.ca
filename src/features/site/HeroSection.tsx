"use client"

import { useEffect, useRef, useState } from "react"
import gsap from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"
import { HeroSky } from "./HeroSky"

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger)
}

// Last word "O" triggers the BOOOK merge reveal
const WORDS = ["night", "stay", "guest", "day", "km", "smile", "O"]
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

  // Mobile: the words follow the scroll, like the desktop (REQ-894): no timer. The hero is sticky inside a tall box and the
  // scroll position through the box picks the word, so scrolling back goes back through the words.
  useEffect(() => {
    if (!isMobile) return
    const container = containerRef.current
    if (!container) return
    const st = ScrollTrigger.create({
      trigger: container,
      start: "top top",
      end: "bottom bottom",
      onUpdate: (self) => setMobileStep(Math.min(WORDS.length, Math.floor(self.progress * (WORDS.length + 1)))),
    })
    return () => { st.kill() }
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
          gsap.to(slot, { opacity: 1, fontSize: "clamp(2.5rem, 6vw, 9rem)", filter: "blur(0px)", duration: 0.25, ease: "power3.out" })
        } else if (Math.abs(diff) === 1) {
          gsap.to(slot, { opacity: 0.3, fontSize: "clamp(1.875rem, 4.5vw, 6.75rem)", filter: "blur(1px)", duration: 0.25, ease: "power3.out" })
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
          // Always kill in-flight merge tweens and restore state when scrolling back
          gsap.killTweensOf([bookWord, subtext, leftCol, rightCol, boookReveal])
          if (boookReveal.style.display !== "none") {
            boookReveal.style.display = "none"
            gsap.set(boookReveal, { opacity: 0 })
          }
          gsap.set(leftCol, { opacity: 1 })
          gsap.set(rightCol, { opacity: 1 })
          // Only clear transform/opacity: never fontSize (that's React-managed)
          gsap.set(bookWord, { clearProps: "transform,opacity,x,y,scale" })
          gsap.set(subtext, { clearProps: "transform,opacity,x,y,scale" })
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
    if (diff === 0) return { opacity: 1, fontSize: "clamp(2.75rem,12vw,4rem)", filter: "blur(0px)" }
    if (Math.abs(diff) === 1) return { opacity: 0.3, fontSize: "clamp(2rem,9vw,3rem)", filter: "blur(1px)" }
    return { opacity: 0, fontSize: "clamp(2rem,9vw,3rem)", filter: "blur(1px)" }
  }

  return (
    <div
      ref={containerRef}
      style={{ height: `${(WORDS.length + 2) * 100}dvh` }}
    >
      <div
        ref={stickyRef}
        className="w-full overflow-hidden"
        style={{
          height: "100dvh",
          backgroundColor: "#0A0A0A",
          position: "sticky",
          top: 0,
        }}
      >
        <HeroSky />
        {/* ── Single row: "book with an extra" + word wheel ── */}
        <div
          className={`absolute inset-0 flex px-8 md:px-16 lg:px-24 ${isMobile ? "flex-col items-start justify-center gap-3" : "items-center justify-center"}`}
          style={{
            opacity: isMobile && showBoook ? 0 : 1,
            transition: isMobile ? "opacity 300ms ease" : undefined,
          }}
        >
          {/* Left: "book" + "with an extra" */}
          <div
            ref={leftColRef}
            className={`flex whitespace-nowrap flex-shrink-0 ${isMobile ? "flex-col items-start gap-1" : "items-baseline gap-4"}`}
          >
            {/* "book": the word that will animate into BOOOK */}
            <span
              ref={bookWordRef}
              className="font-bold text-white leading-none inline-block"
              style={{
                fontSize: isMobile ? "clamp(2.25rem, 10.5vw, 3.25rem)" : "clamp(2.5rem, 6vw, 9rem)",
                transformOrigin: "left center",
              }}
            >
              book
            </span>

            {/* "with an extra": fades out during merge */}
            <span
              ref={subtextRef}
              className="font-bold text-white leading-none"
              style={{ fontSize: isMobile ? "clamp(2.25rem, 10.5vw, 3.25rem)" : "clamp(2.5rem, 6vw, 9rem)" }}
            >
              with an extra
            </span>
          </div>

          {/* Word-space gap */}
          <div className="flex-shrink-0 ml-2" />

          {/* Right: word wheel */}
          <div
            ref={rightColRef}
            className="flex-shrink-0"
            style={{ overflow: "hidden" }}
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
                transition: isMobile ? "transform 300ms cubic-bezier(0.22,1,0.36,1)" : undefined,
                willChange: "transform",
              }}
            >
              {WORDS.map((word, i) => {
                const isGoldO = word === "O"
                const style = isMobile ? getMobileSlotStyle(i) : {
                  opacity: i === 0 ? 1 : 0.3,
                  fontSize: i === 0 ? "clamp(2.5rem, 6vw, 9rem)" : "clamp(1.875rem, 4.5vw, 6.75rem)",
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
        </div>

        {/* ── BOOOK centered reveal ────────────────────── */}
        <div
          ref={boookRevealRef}
          className="absolute inset-0 items-center justify-center"
          style={{
            display: isMobile ? (showBoook ? "flex" : "none") : "none",
            opacity: isMobile && showBoook ? 1 : 0,
            transition: "opacity 300ms ease",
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
        {(!isMobile || mobileStep === 0) && (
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
