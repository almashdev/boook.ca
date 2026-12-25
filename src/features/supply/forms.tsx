"use client"

import { useState } from "react"
import { AppleRelayNote } from "@almash/kit/forms/relay-note"
import { sendForm } from "@/features/site/SiteContext"

// The three public forms of local listings (REQ-119): ask for dates, "is this your business", and open a listing account.
// Each goes through the one bot-checked endpoint; what was typed stays when it cannot send.
const input = "w-full border border-gray-300 p-3 text-base bg-white mt-1"
const label = "text-sm font-medium text-[#0A0A0A]"
const dark = "py-3 px-6 bg-[#0A0A0A] text-white font-medium disabled:opacity-50 min-h-11"
const okMail = (v: string) => /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(v.trim())
type State = "idle" | "sending" | "sent"

export function DatesForm({ items, stay, direct }: { items: Array<{ id: string; title: string }>; stay: boolean; direct: boolean }) {
  const [f, setF] = useState({ item: items[0]?.id ?? "", from: "", to: "", guests: "2", name: "", email: "", phone: "", message: "" })
  const [state, setState] = useState<State>("idle"), [problem, setProblem] = useState(""), [done, setDone] = useState<{ number: string; business: string; sent: boolean }>({ number: "", business: "", sent: false })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const missing = [!f.from && (stay ? "a check-in day" : "a day"), stay && !(f.to > f.from) && "a check-out day after it", !f.name.trim() && "your name", !okMail(f.email) && "an email address"].filter(Boolean) as string[]
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (missing.length) return
    setState("sending"); setProblem("")
    const r = await sendForm({ form: "supply_request", listing: f.item, check_in: f.from, check_out: f.to || f.from, guests: Number(f.guests) || undefined, name: f.name, email: f.email, phone: f.phone || undefined, message: f.message || undefined })
    if (r.ok) { setDone({ number: String(r.data.number ?? ""), business: String(r.data.business ?? "the business"), sent: r.data.sent === true }); setState("sent") } else { setProblem(r.error); setState("idle") }
  }
  if (state === "sent") return (
    <div role="status" className="p-6 bg-[#F5F3F0] border border-gray-200">
      <p className="text-lg font-semibold text-[#0A0A0A] mb-1">{done.sent ? `Your request ${done.number} is on its way.` : `We have your request ${done.number}.`}</p>
      <p className="text-gray-700">{done.sent ? "We emailed you a copy. If they cannot do it, or do not answer, we ask a similar one nearby." : `A person on our team contacts ${done.business} for you and writes to you with the answer. If you are in a hurry, contact them yourself too: the details are in the email we sent you.`} Nothing is booked or charged yet.</p>
    </div>)
  return (
    <form onSubmit={submit} noValidate className="grid gap-4 p-5 bg-[#F5F3F0] border border-gray-200">
      {items.length > 1 && <label className={label}>What would you like<select className={input} value={f.item} onChange={set("item")}>{items.map((i) => <option key={i.id} value={i.id}>{i.title}</option>)}</select></label>}
      <div className="grid sm:grid-cols-3 gap-4">
        <label className={label}>{stay ? "Check-in" : "First day"}<input className={input} type="date" required value={f.from} onChange={set("from")} /></label>
        <label className={label}>{stay ? "Check-out" : "Last day (optional)"}<input className={input} type="date" min={f.from || undefined} value={f.to} onChange={set("to")} /></label>
        <label className={label}>People<input className={input} type="number" min={1} max={60} inputMode="numeric" value={f.guests} onChange={set("guests")} /></label>
        <label className={label}>Your name<input className={input} required autoComplete="name" value={f.name} onChange={set("name")} /></label>
        <label className={label}>Email<input id="sr-email" className={input} type="email" required autoComplete="email" value={f.email} onChange={set("email")} /></label>
        <label className={label}>Phone (optional)<input className={input} type="tel" autoComplete="tel" value={f.phone} onChange={set("phone")} /></label>
      </div>
      <AppleRelayNote inputId="sr-email" className="text-xs text-gray-600" />
      <label className={label}>Anything they should know (optional)<textarea className={input} rows={3} maxLength={2000} value={f.message} onChange={set("message")} /></label>
      {problem && <p role="alert" className="text-sm text-red-700">{problem}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={state === "sending" || missing.length > 0} title={missing.length > 0 ? "Fill in what is listed as missing first." : undefined} className={dark}>{state === "sending" ? "Sending" : direct ? "Ask for these dates" : "Ask our team"}</button>
        {missing.length > 0 && <p className="text-sm text-gray-600">Still needed: {missing.join(", ")}.</p>}
      </div>
      <p className="text-xs text-gray-600">{direct ? "Free to ask. They see your name, email and phone only after they say yes, and you pay them directly." : "Free to ask. Our team shares your name, email and phone with them only when they can do your dates, and you pay them directly."}</p>
    </form>
  )
}

export function ClaimForm({ slug }: { slug: string }) {
  const [email, setEmail] = useState(""), [why, setWhy] = useState("claim"), [state, setState] = useState<State>("idle"), [problem, setProblem] = useState("")
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!okMail(email)) return
    setState("sending"); setProblem("")
    const r = await sendForm({ form: "supply_claim", listing: slug, email, role: why })
    if (r.ok) setState("sent"); else { setProblem(r.error); setState("idle") }
  }
  if (state === "sent") return <p role="status" className="text-gray-700">Thank you. If this is an address on the business&apos;s own website, the link is in your inbox now. If not, our team checks it and answers within one business day.</p>
  return (
    <form onSubmit={submit} noValidate className="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
      <label className={label}>Your work email<input className={input} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className={label}>I want to<select className={input} value={why} onChange={(e) => setWhy(e.target.value)}><option value="claim">Manage this page</option><option value="photos">Remove my photos</option><option value="remove">Remove this page</option></select></label>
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
    if (r.ok) setState("sent"); else { setProblem(r.error); setState("idle") }
  }
  if (state === "sent") return <p role="status" className="p-5 bg-[#F5F3F0] border border-gray-200 text-[#0A0A0A]">Check your email. The link there opens your listing form. It works once, for 30 minutes.</p>
  return (
    <form onSubmit={submit} noValidate className="grid gap-4 p-5 bg-[#F5F3F0] border border-gray-200 max-w-xl">
      <label className={label}>Your name or business<input className={input} autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <label className={label}>Email<input className={input} type="email" required autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
      {problem && <p role="alert" className="text-sm text-red-700">{problem}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={state === "sending" || !okMail(f.email)} title={okMail(f.email) ? undefined : "Type your email address first."} className={dark}>{state === "sending" ? "Sending" : "Start my listing"}</button>
        {!okMail(f.email) && <p className="text-sm text-gray-600">Still needed: an email address.</p>}
      </div>
    </form>
  )
}
