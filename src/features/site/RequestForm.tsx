"use client"

import { DateField } from '@almash/kit/ui/date-field'
import { torontoToday } from "@/lib/toronto-day"
import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { CaptureForm, captureSent } from "@almash/kit/leads/capture"
import { AppleRelayNote } from "@almash/kit/forms/relay-note"
import { RequestSteps } from "@almash/kit/request-steps"
import { NeedDays, STEP_BUTTONS } from "@/features/site/steps"
import { DatesOpen } from "@/features/site/DatesOpen"
import { RangeCalendar } from "@/features/site/RangeCalendar"
import { dayRange, stayTimes } from "@/lib/dates"
import { useKept } from "@almash/kit/forms/keep"
import { addNights } from "@/lib/quote-nudge"
import { sendForm, toView, useSite } from "@/features/site/SiteContext"
import { dollars, estimateCents, nightsBetween, nightsOverlap, unitLabel, type PriceUnit } from "@/lib/money"

export interface RequestListing { slug: string; title: string; price_cents: number; price_unit: PriceUnit; max_guests: number; is_sample: boolean; taken?: Array<[string, string]>; instant_book?: boolean; min_nights?: number }
interface Quote { nudge?: { text: string; button: string; addNights: number } | null; lines: Array<{ code: string; label: string; amount_cents: number }>; total_cents: number; deposit_cents: number; instant_book: boolean; free: boolean; check_in_time?: string; check_out_time?: string; open?: Array<{ from: string; to: string }> }

// The stay request form: a calendar of available and taken nights (typed dates stay as the way without script), guests, name,
// email, phone, message. It shows the live price, offers the next available dates when the nights are taken, lists what is
// missing beside the send button and keeps what was typed. On a phone the price and the way here stay at the foot of the page.
export function RequestForm({ listing, dateFrom = "", dateTo = "", guests = 1 }: { listing: RequestListing; dateFrom?: string; dateTo?: string; guests?: number }) {
  const { contactEmail } = useSite()
  const [f, setF, forget] = useKept(`stay-${listing.slug}`, { name: "", email: "", phone: "", message: "", check_in: dateFrom, check_out: dateTo, guests, consent: false, heard: "" })
  const [status, setStatus] = useState<"idle" | "loading" | "success">("idle")
  // r50 (3900): on a property with instant book the guest chooses Book instantly or Request to book
  const [how, setHow] = useState<"instant" | "request">("instant")
  const [error, setError] = useState("")
  const [sent, setSent] = useState<{ number?: string | null; token?: string | null; offer?: string | null }>({})
  const [quote, setQuote] = useState<Quote | null>(null)
  const [quoteNote, setQuoteNote] = useState("")
  const today = torontoToday()
  const box = useRef<HTMLDivElement>(null)
  const [away, setAway] = useState(false)   // the bar at the foot steps aside while the form itself is on screen
  useEffect(() => { const el = box.current; if (!el || !("IntersectionObserver" in window)) return
    const io = new IntersectionObserver(([e]) => setAway(!!e?.isIntersecting), { rootMargin: "0px 0px -20% 0px" }); io.observe(el); return () => io.disconnect() }, [])
  const setDates = (check_in: string, check_out: string) => setF((x) => ({ ...x, check_in, check_out }))
  const nights = nightsBetween(f.check_in, f.check_out)
  const total = estimateCents(listing.price_cents, listing.price_unit, nights, f.guests)
  const clash = !!f.check_in && !!f.check_out && (listing.taken ?? []).some(([a, b]) => nightsOverlap(f.check_in, f.check_out, a, b))
  // the real price for these dates (nights, cleaning fee, each tax), from the same function the offer uses
  useEffect(() => {
    if (listing.is_sample || !f.check_in || !f.check_out || f.check_out <= f.check_in) return
    const ctl = new AbortController()
    const t = window.setTimeout(() => {
      fetch(`/api/quote?listing=${listing.slug}&check_in=${f.check_in}&check_out=${f.check_out}&guests=${f.guests}`, { signal: ctl.signal })
        .then(async (r) => { const j = (await r.json()) as Quote & { error?: string }; if (r.ok) { setQuote(j); setQuoteNote("") } else { setQuote(null); setQuoteNote(j.error ?? "") } })
        .catch(() => undefined)
    }, 300)
    return () => { ctl.abort(); window.clearTimeout(t) }
  }, [listing.slug, listing.is_sample, f.check_in, f.check_out, f.guests])
  const priced = quote && !listing.is_sample && f.check_in && f.check_out > f.check_in ? quote : null

  const missing = useMemo(() => {
    const m: string[] = []
    if (!f.check_in) m.push("Check-in date")
    if (!f.check_out) m.push("Check-out date")
    else if (f.check_in && f.check_out <= f.check_in) m.push("A check-out date after check-in")
    if (f.guests > listing.max_guests) m.push(`${listing.max_guests} guests or fewer`)
    if (!f.name.trim()) m.push("Full name")
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(f.email.trim())) m.push("Email address")
    return m
  }, [f, listing.max_guests])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (missing.length) { setError(`Still needed: ${missing.join(", ")}.`); return }
    setStatus("loading"); setError("")
    const r = await sendForm({ form: "stay_request", listing: listing.slug, check_in: f.check_in, check_out: f.check_out, guests: f.guests, name: f.name, email: f.email, phone: f.phone, message: f.message, consent_marketing: f.consent, ...(priced?.instant_book ? { how } : {}), detail: f.heard ? { heard: f.heard } : {} })
    if (r.ok) { captureSent("stay_request"); forget(); setSent({ number: r.data.number as string | null, token: r.data.token as string | null, offer: (r.data.offer_token as string | null) ?? null }); setStatus("success") }
    else { setError(r.error); setStatus("idle") }
  }

  const chosen = !!f.check_in && f.check_out > f.check_in
  const short = chosen && nights < (listing.min_nights ?? 1)
  // days kept from an earlier visit that have passed are picked again
  useEffect(() => { if (f.check_in && f.check_in < today) setDates("", "") }, [f.check_in, today])   // eslint-disable-line react-hooks/exhaustive-deps
  // no answer from the price yet (or a sample): the calendar on the page still knows the taken nights
  const nightsTaken = chosen && (clash || priced?.free === false)

  if (status === "success") return (
    <div ref={toView} className="p-8 text-center" role="status">
      <div className="text-5xl mb-4 text-[#C9A84C]" aria-hidden="true">✓</div>
      <p className="text-xl font-bold text-[#0A0A0A] mb-2">{sent.number ? `Request ${sent.number} sent.` : "Message sent."}</p>
      <p className="text-gray-600 mb-6">We will email you shortly.</p>
      <div className="flex flex-wrap gap-3 justify-center">
        {sent.offer && <Link href={`/offer/${sent.offer}`} className="px-6 py-3 bg-[#C9A84C] text-[#0A0A0A] font-bold">These dates are available: sign and pay now</Link>}
        {sent.token && <Link href={`/my-request/${sent.token}`} className="px-6 py-3 bg-[#0A0A0A] text-white font-medium">See my request</Link>}
      </div>
    </div>
  )

  const field = "w-full border border-gray-200 p-3 text-sm"
  return (
    <div ref={box} id="request" className="scroll-mt-20">
    <div className="bk-bar web-only" data-away={away || undefined} data-testid="sticky-bar">
      <p className="text-sm min-w-0"><strong className="block text-base">{priced ? `${dollars(priced.total_cents)} in total` : `${dollars(listing.price_cents)} / ${unitLabel(listing.price_unit)}`}</strong><span className="text-gray-600">{chosen ? dayRange(f.check_in, f.check_out) : "Pick your dates"}</span></p>
      <a href="#request" className="shrink-0 inline-flex items-center min-h-11 px-5 bg-[#C9A84C] text-[#0A0A0A] font-bold text-sm">{chosen ? "Request these dates" : "Request"}</a>
    </div>
    <form onSubmit={submit} method="post" className="p-4 sm:p-6 flex flex-col gap-4" noValidate>
      <CaptureForm form="stay_request" />
      <RequestSteps {...STEP_BUTTONS} steps={[
        { title: "Your dates", body: <>
      <RangeCalendar from={f.check_in} to={f.check_out} taken={listing.taken ?? []} today={today} onChange={setDates} />
      <p className="text-sm" role="status" data-testid="chosen">{chosen ? <><strong>{dayRange(f.check_in, f.check_out)}</strong>, {nights} night{nights === 1 ? "" : "s"}</> : f.check_in ? "Now press your check-out day." : "Press your check-in day."}{(listing.min_nights ?? 1) > 1 ? ` Stays here are ${listing.min_nights} nights or more.` : ""}</p>
      <details><summary className="text-sm underline cursor-pointer py-3">Type the dates instead</summary>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-3 pt-1">
          <label className="block min-w-0 text-xs font-medium text-gray-600">Check-in<DateField id="rf-in" name="check_in" min={today} value={f.check_in} onChange={(e) => setDates(e.target.value, f.check_out)} className="mt-1 w-full h-11 border border-gray-300 px-2" suppressHydrationWarning /></label>
          <label className="block min-w-0 text-xs font-medium text-gray-600">Check-out<DateField id="rf-out" name="check_out" min={f.check_in || today} value={f.check_out} onChange={(e) => setDates(f.check_in, e.target.value)} className="mt-1 w-full h-11 border border-gray-300 px-2" suppressHydrationWarning /></label>
        </div></details>
      <div>
        <label htmlFor="rf-guests" className="block text-xs font-medium text-gray-600 mb-1">Guests (up to {listing.max_guests})</label>
        <input id="rf-guests" type="number" inputMode="numeric" min={1} max={listing.max_guests} value={f.guests} onChange={(e) => setF({ ...f, guests: Math.max(1, Number(e.target.value) || 1) })} className="w-full border border-gray-200 p-2 text-sm" />
      </div>
      {nightsTaken && <DatesOpen slug={listing.slug} from={f.check_in} to={f.check_out} open={priced?.open ?? []} onPick={setDates} />}
      {quoteNote && <p role="alert" className="text-sm text-red-600">{quoteNote}</p>}
      {priced ? (
        <div className="bg-gray-50 p-4" data-testid="quote">
          <dl className="text-sm">{priced.lines.map((l) => <div key={l.code + l.label} className="flex justify-between gap-3 py-0.5"><dt className="text-gray-600">{l.label}</dt><dd>{l.amount_cents < 0 ? `-${dollars(-l.amount_cents, true)}` : dollars(l.amount_cents, true)}</dd></div>)}
            <div className="flex justify-between gap-3 pt-2 mt-2 border-t border-gray-200 font-bold text-[#0A0A0A]"><dt>Total</dt><dd>{dollars(priced.total_cents, true)}</dd></div></dl>
          {stayTimes(priced.check_in_time, priced.check_out_time) && <p className="text-xs text-gray-600 mt-2" data-testid="quote-times">{stayTimes(priced.check_in_time, priced.check_out_time)}</p>}
          {priced.nudge && <p className="flex flex-wrap items-center gap-2 text-sm mt-2 rounded-lg bg-gray-50 px-3 py-2" role="status" data-testid="estimate-upsell"><span className="flex-1 min-w-[12rem]">{priced.nudge.text}</span><button type="button" className="underline font-semibold" onClick={() => setF({ ...f, check_out: addNights(f.check_in, nights + priced.nudge!.addNights) })} data-testid="estimate-upsell-add">{priced.nudge.button}</button></p>}
          {priced.deposit_cents > 0 && <p className="text-xs text-gray-600 mt-2">Plus a damage deposit hold of {dollars(priced.deposit_cents, true)} before check-in. It is a hold, not a charge.</p>}
          {priced.instant_book && <fieldset className="mt-3 grid gap-1 text-sm" data-testid="book-choice"><legend className="text-xs font-medium text-gray-600 mb-1">How do you want to book?</legend>
            <label className="flex items-start gap-2"><input type="radio" name="how" value="instant" checked={how === "instant"} onChange={() => setHow("instant")} className="mt-1" /><span><strong>Book instantly</strong>: {priced.free ? "these dates are available, so you sign and pay right after sending" : "some nights are taken, so it goes as a request and we suggest the closest available dates"}</span></label>
            <label className="flex items-start gap-2"><input type="radio" name="how" value="request" checked={how === "request"} onChange={() => setHow("request")} className="mt-1" /><span><strong>Request to book</strong>: we answer first with an offer, nothing is charged</span></label>
          </fieldset>}
        </div>
      ) : (
      <div className="bg-gray-50 p-4 flex justify-between items-center gap-3">
        <span className="text-sm text-gray-600">
          {listing.price_unit === "night" || listing.price_unit === "day" ? `${dollars(listing.price_cents)} × ${Math.max(nights, 1)} ${unitLabel(listing.price_unit)}${Math.max(nights, 1) > 1 ? "s" : ""}`
            : listing.price_unit === "person" ? `${dollars(listing.price_cents)} × ${f.guests} guest${f.guests > 1 ? "s" : ""}` : `${dollars(listing.price_cents)} per ${unitLabel(listing.price_unit)}`}
          <span className="block text-xs">Estimate before taxes and fees</span>
        </span>
        <span className="font-bold text-[#0A0A0A]">{dollars(total)}</span>
      </div>)}
          <NeedDays ok={chosen && !clash && !short && !quoteNote} label={short ? `A stay of ${listing.min_nights} nights or more` : "Check-in and check-out days"} />
        </> },
        { title: "Your details", body: <>
      <div>
        <label htmlFor="rf-name" className="block text-sm font-medium text-[#0A0A0A] mb-1">Full Name *</label>
        <input id="rf-name" name="name" required autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={field} />
      </div>
      <div>
        <label htmlFor="rf-email" className="block text-sm font-medium text-[#0A0A0A] mb-1">Email *</label>
        <input id="rf-email" name="email" type="email" required autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className={field} /><AppleRelayNote inputId="rf-email" className="text-xs text-gray-600 mt-1" />
      </div>
      <div>
        <label htmlFor="rf-phone" className="block text-sm font-medium text-[#0A0A0A] mb-1">Phone</label>
        <input id="rf-phone" name="phone" type="tel" autoComplete="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} className={field} />
      </div>
      <div>
        <label htmlFor="rf-msg" className="block text-sm font-medium text-[#0A0A0A] mb-1">Message (optional)</label>
        <textarea id="rf-msg" rows={2} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} className={`${field} resize-none`} placeholder="Purpose of the stay, arrival time, a prize code..." />
      </div>
      <div>
        <label htmlFor="rf-heard" className="block text-sm font-medium text-[#0A0A0A] mb-1">How did you hear about us? (optional)</label>
        <select id="rf-heard" value={f.heard} onChange={(e) => setF({ ...f, heard: e.target.value })} className={field}>
          <option value="">Choose one</option>{["Google or another search", "A friend or family", "Instagram, TikTok or Facebook", "A listing site", "I stayed with BOOOK before", "Something else"].map((x) => <option key={x}>{x}</option>)}
        </select>
      </div>
      <label className="flex items-start gap-2 text-sm text-gray-600">
        <input type="checkbox" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} className="mt-1" />
        <span>Email me BOOOK offers and new places. Optional. Unsubscribe with one click at any time.</span>
      </label>
        </> },
      ]} />
      <div className="rqs-send flex flex-col gap-4">
      {error && <p role="alert" className="text-sm text-red-600">{error} <span className="text-gray-600">You can also write to {contactEmail}.</span></p>}
      {!error && missing.length > 0 && <p className="text-xs text-gray-600">Still needed: {missing.join(", ")}.</p>}
      <button type="submit" disabled={status === "loading"} title={status === "loading" ? 'One moment: this is still working.' : undefined} className="py-3 bg-[#0A0A0A] text-white font-medium disabled:opacity-50">
        {status === "loading" ? "Sending..." : listing.is_sample ? "Request one like this" : priced?.instant_book ? (how === "instant" ? "Book instantly" : "Request to book") : "Send stay request"}
      </button>
      <p className="text-xs text-gray-600">By sending you agree to our <Link href="/terms" className="underline">Terms of Service</Link> and <Link href="/privacy" className="underline">Privacy Policy</Link>.</p>
      </div>
    </form></div>
  )
}
