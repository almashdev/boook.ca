"use client"

import { DateField } from '@almash/kit/ui/date-field'
import { torontoToday } from "@/lib/toronto-day"
import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { FIVE } from "@/lib/offer"
import { HeroSky } from "./HeroSky"

// The last word "O" becomes the BOOOK reveal.
const WORDS = ["night", "stay", "guest", "day", "km", "smile", "O"]

/** What, when and how many: opens /book with the filters in the address. A plain GET form, so it works without script. */
function HeroSearch() {
  const router = useRouter()
  const [from, setFrom] = useState("")
  const today = torontoToday()
  const field = "mt-1 block w-full h-11 min-w-0 bg-white text-[#0A0A0A] border border-gray-300 px-2 appearance-none"
  const label = "block min-w-0 text-xs font-medium text-white/80"
  return (
    <form action="/book" role="search" aria-label="Find something to book" data-testid="home-search" className="bk-hero__search"
      onSubmit={(e) => { e.preventDefault(); const q = new URLSearchParams([...new FormData(e.currentTarget)].flatMap(([k, v]) => (v ? [[k, String(v)]] : []))); router.push(`/book?${q}`) }}>
      <label className={label}>What<select name="type" className={field}><option value="">Everything</option>{FIVE.map((k) => <option key={k.type} value={k.type}>{k.label}</option>)}</select></label>
      <label className={label}>Guests<input name="guests" type="number" inputMode="numeric" min={1} max={50} defaultValue={1} className={field} /></label>
      <label className={`${label} max-md:col-span-2`}>From<DateField name="from" min={today} value={from} onChange={(e) => setFrom(e.target.value)} className={field} suppressHydrationWarning /></label>
      <label className={`${label} max-md:col-span-2`}>To<DateField name="to" min={from || today} className={field} suppressHydrationWarning /></label>
      <button className="bk-hero__go h-11 px-6 bg-[#C9A84C] text-[#0A0A0A] font-bold">Search</button>
    </form>
  )
}

// The night sky, "book with an extra ..." and the search. The words follow the scroll and never a timer (REQ-894): the
// hero stays put for a little over half a screen while they turn, then the page carries on. The space comes from the
// CSS (globals.css, .bk-hero); with reduced motion there is no extra scroll and the first word stays. On a phone nothing
// is pinned: the hero is short, what there is to book shows under it, and the words turn while it scrolls away.
export function HeroSection() {
  const box = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState(0)
  useEffect(() => {
    let frame = 0
    const read = () => { frame = 0
      const el = box.current; if (!el) return
      const room = el.offsetHeight - window.innerHeight
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduced"
      const way = room > 40 ? room : !still && innerWidth < 768 ? el.offsetHeight * 0.45 : 0
      setStep(way ? Math.min(WORDS.length, Math.max(0, Math.floor((window.scrollY / way) * (WORDS.length + 1)))) : 0) }
    const on = () => { if (!frame) frame = requestAnimationFrame(read) }
    read(); window.addEventListener("scroll", on, { passive: true }); window.addEventListener("resize", on)
    return () => { cancelAnimationFrame(frame); window.removeEventListener("scroll", on); window.removeEventListener("resize", on) }
  }, [])
  const at = Math.min(step, WORDS.length - 1), done = step >= WORDS.length
  return (
    <div ref={box} className="bk-hero">
      <div className="bk-hero__pin">
        <HeroSky />
        <div className="bk-hero__words" data-done={done || undefined}>
          <h1 className="bk-hero__name">BOO<span className="text-[#C9A84C]">O</span>K</h1>
          <p className="bk-hero__line"><span>book with an extra</span>
            <span className="bk-hero__reel"><span className="sr-only">night</span>
              <span aria-hidden="true" className="bk-hero__track" style={{ transform: `translate3d(0, calc(var(--slot) * ${1 - at}), 0)` }}>
                {WORDS.map((w, i) => <span key={w} data-near={Math.abs(i - at)} className={w === "O" ? "text-[#C9A84C]" : undefined}>{w}</span>)}</span></span></p>
        </div>
        <HeroSearch />
      </div>
    </div>
  )
}
