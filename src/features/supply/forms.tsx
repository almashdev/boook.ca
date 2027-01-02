"use client"

import { DateField } from '@almash/kit/ui/date-field'
import { useEffect, useRef, useState } from "react"
import { CaptureForm, captureSent } from "@almash/kit/leads/capture"
import { AppleRelayNote } from "@almash/kit/forms/relay-note"
import { RequestSteps } from "@almash/kit/request-steps"
import { NeedDays, STEP_BUTTONS } from "@/features/site/steps"
import { sendForm, toView } from "@/features/site/SiteContext"
import { dayRange } from "@/lib/dates"
import { ChosenDays, ItemCalendar, useAsk } from "./ask"
import { NEEDS } from "./words"

// The three public forms of local listings (REQ-119): ask for dates, take my photos or my page off (the claim itself is features/claim), and open a listing account.
// Each goes through the one bot-checked endpoint; what was typed stays when it cannot send.
const input = "w-full border border-gray-300 p-3 text-base bg-white mt-1"
const label = "text-sm font-medium text-[#0A0A0A]"
const dark = "py-3 px-6 bg-[#0A0A0A] text-white font-medium disabled:opacity-50 min-h-11"
const okMail = (v: string) => /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(v.trim())
type State = "idle" | "sending" | "sent"

export function DatesForm({ guests = "2", kind }: { guests?: string; /** the kind we picked it for (REQ-148) */ kind?: string }) {
  const { items, one, from, to, today, clash, pick, setDates } = useAsk(), stay = one.stay
  const [f, setF] = useState({ guests, name: "", email: "", phone: "", message: "" }), [more, setMore] = useState<Record<string, string>>({})
  const needs = NEEDS[one.kind]
  const [state, setState] = useState<State>("idle"), [problem, setProblem] = useState(""), [number, setNumber] = useState("")
  const box = useRef<HTMLDivElement>(null), [away, setAway] = useState(false)   // the bar at the foot steps aside while the form is on screen
  useEffect(() => { const el = box.current; if (!el || !("IntersectionObserver" in window)) return
    const io = new IntersectionObserver(([e]) => setAway(!!e?.isIntersecting), { rootMargin: "0px 0px -20% 0px" }); io.observe(el); return () => io.disconnect() }, [state])
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const missing = [!from && (stay ? "a check-in day" : "a day"), stay && !(to > from) && "a check-out day after it", clash && "days that are available", !f.name.trim() && "your name", !okMail(f.email) && "an email address", f.phone.replace(/\D/g, "").length < 10 && "a phone number", ...needs.filter((n) => n.required && !more[n.key]?.trim()).map((n) => n.label.toLowerCase())].filter(Boolean) as string[]
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (missing.length) return
    setState("sending"); setProblem("")
    const r = await sendForm({ form: "supply_request", listing: one.id, pick: kind, check_in: from, check_out: to || from, guests: Number(f.guests) || undefined, name: f.name, email: f.email, phone: f.phone, message: f.message || undefined, detail: Object.fromEntries(needs.map((n) => [n.key, more[n.key] ?? ""]).filter(([, v]) => v)) })
    if (r.ok) { captureSent("supply_request"); setNumber(String(r.data.number ?? "")); setState("sent") } else { setProblem(r.error); setState("idle") }
  }
  if (state === "sent") return (
    <div ref={toView} role="status" className="scroll-mt-24 p-6 bg-[#F5F3F0] border border-gray-200">
      <p className="text-lg font-semibold text-[#0A0A0A] mb-1">Request {number} sent.</p>
      <p className="text-gray-700">We will email you shortly.</p>
    </div>)
  const typed = (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-3">
      <label className={`${label} min-w-0`}>{stay ? "Check-in" : "First day"}<DateField className={input} min={today} value={from} onChange={(e) => setDates(e.target.value, to)} /></label>
      <label className={`${label} min-w-0`}>{stay ? "Check-out" : "Last day (optional)"}<DateField className={input} min={from || today} value={to} onChange={(e) => setDates(from, e.target.value)} /></label>
    </div>)
  return (
    <div ref={box}>
    <div className="bk-bar" data-away={away || undefined} data-testid="sticky-bar">
      <p className="text-sm min-w-0"><strong className="block text-base truncate">{one.price}</strong><span className="block text-gray-600 truncate">{from ? dayRange(from, to || from) : items.length > 1 ? one.title : "Pick your dates"}</span></p>
      <a href="#request" className="shrink-0 inline-flex items-center min-h-11 px-5 bg-[#C9A84C] text-[#0A0A0A] font-bold text-sm">Request</a>
    </div>
    <form onSubmit={submit} method="post" noValidate className="grid grid-cols-1 gap-4 p-5 bg-[#F5F3F0] border border-gray-200">
      <CaptureForm form="supply_request" />
      <RequestSteps {...STEP_BUTTONS} steps={[
        { title: "Your dates", body: <>
          {items.length > 1 ? <><label className={label}>What would you like<select className={input} value={one.id} onChange={(e) => pick(e.target.value)}>{items.map((i) => <option key={i.id} value={i.id}>{i.title}</option>)}</select></label>{typed}</>
            : <><div className="bg-white border border-gray-200 p-3"><ItemCalendar id={one.id} /></div><ChosenDays /><details><summary className="text-sm underline cursor-pointer py-3">Type the dates instead</summary>{typed}</details></>}
          <NeedDays ok={!!from && (!stay || to > from) && !clash} label={stay ? "Check-in and check-out days" : "A day"} />
          {clash && <p role="alert" className="text-sm text-red-700">Some of these days are taken. Pick other days.</p>}
          <div className="grid sm:grid-cols-2 gap-4">
            <label className={label}>People<input className={input} type="number" min={1} max={500} inputMode="numeric" value={f.guests} onChange={set("guests")} /></label>
            {needs.map((n) => <label key={`${one.kind}-${n.key}`} className={label}><span>{n.label}</span>{n.type === "choice"
              ? <select className={input} required={n.required} value={more[n.key] ?? ""} onChange={(e) => setMore({ ...more, [n.key]: e.target.value })}><option value="">Pick one</option>{n.choices!.map((c) => <option key={c}>{c}</option>)}</select>
              : <input className={input} type={n.type} required={n.required} min={n.type === "number" ? 1 : undefined} inputMode={n.type === "number" ? "numeric" : undefined} maxLength={120} value={more[n.key] ?? ""} onChange={(e) => setMore({ ...more, [n.key]: e.target.value })} />}</label>)}
          </div>
        </> },
        { title: "Your details", body: <>
          <div className="grid sm:grid-cols-2 gap-4">
            <label className={label}>Your name<input name="name" className={input} required autoComplete="name" value={f.name} onChange={set("name")} /></label>
            <label className={label}>Email<input id="sr-email" name="email" className={input} type="email" required autoComplete="email" value={f.email} onChange={set("email")} /></label>
            <label className={label}>Phone<input name="phone" className={input} type="tel" required autoComplete="tel" value={f.phone} onChange={set("phone")} /></label>
          </div>
          <AppleRelayNote inputId="sr-email" className="text-xs text-gray-600" />
          <label className={label}>Anything else (optional)<textarea className={input} rows={3} maxLength={2000} value={f.message} onChange={set("message")} /></label>
        </> },
      ]} />
      <div className="rqs-send grid gap-3">
        {problem && <p role="alert" className="text-sm text-red-700">{problem}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={state === "sending" || missing.length > 0} title={missing.length > 0 ? "Fill in what is listed as missing first." : undefined} className={`${dark} max-sm:w-full`}>{state === "sending" ? "Sending" : "Request these dates"}</button>
          {missing.length > 0 && <p className="text-sm text-gray-600">Still needed: {missing.join(", ")}.</p>}
        </div>
        <p className="text-xs text-gray-600 [overflow-wrap:anywhere]">Free to request. Nothing is charged now.</p>
      </div>
    </form></div>
  )
}

export function ClaimForm({ slug }: { slug: string }) {
  const [email, setEmail] = useState(""), [why, setWhy] = useState("photos"), [state, setState] = useState<State>("idle"), [problem, setProblem] = useState("")
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!okMail(email)) return
    setState("sending"); setProblem("")
    const r = await sendForm({ form: "supply_claim", listing: slug, email, role: why })
    if (r.ok) { captureSent("supply_claim"); setState("sent") } else { setProblem(r.error); setState("idle") }
  }
  if (state === "sent") return <p role="status" className="text-gray-700">Thank you. If this is an address on the business&apos;s own website, the link is in your inbox now. If not, our team checks it and answers within one business day.</p>
  return (
    <form onSubmit={submit} method="post" noValidate className="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
      <CaptureForm form="supply_claim" />
      <label className={label}>Your work email<input name="email" className={input} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className={label}>I want to<select className={input} value={why} onChange={(e) => setWhy(e.target.value)}><option value="photos">Remove my photos</option><option value="remove">Remove this page</option></select></label>
      <button type="submit" disabled={state === "sending" || !okMail(email)} title={okMail(email) ? undefined : "Type your work email first."} className={dark}>{state === "sending" ? "Sending" : "Send me the link"}</button>
      {problem && <p role="alert" className="text-sm text-red-700 sm:col-span-3">{problem}</p>}
    </form>
  )
}

export function JoinForm() {
  const [f, setF] = useState({ name: "", email: "" }), [state, setState] = useState<State>("idle"), [problem, setProblem] = useState("")
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!okMail(f.email)) return
    setState("sending"); setProblem("")
    const r = await sendForm({ form: "supply_join", name: f.name, email: f.email })
    if (r.ok) { captureSent("supply_join"); setState("sent") } else { setProblem(r.error); setState("idle") }
  }
  if (state === "sent") return <p role="status" className="p-5 bg-[#F5F3F0] border border-gray-200 text-[#0A0A0A]">Check your email. The link there opens your listing form. It works once, for 30 minutes.</p>
  return (
    <form onSubmit={submit} method="post" noValidate className="grid gap-4 p-5 bg-[#F5F3F0] border border-gray-200 max-w-xl">
      <CaptureForm form="supply_join" />
      <label className={label}>Your name or business<input name="name" className={input} autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <label className={label}>Email<input name="email" className={input} type="email" required autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
      {problem && <p role="alert" className="text-sm text-red-700">{problem}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={state === "sending" || !okMail(f.email)} title={okMail(f.email) ? undefined : "Type your email address first."} className={dark}>{state === "sending" ? "Sending" : "Start my listing"}</button>
        {!okMail(f.email) && <p className="text-sm text-gray-600">Still needed: an email address.</p>}
      </div>
    </form>
  )
}
