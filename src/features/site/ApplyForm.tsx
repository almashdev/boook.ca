"use client"

import { useState } from "react"
import { useKept } from "@almash/kit/forms/keep"
import { CaptureForm, captureSent } from "@almash/kit/leads/capture"
import { AppleRelayNote } from "@almash/kit/forms/relay-note"
import { sendForm } from "@/features/site/SiteContext"

// The owner and partner applications. They post to the one capture endpoint; what was typed stays when it cannot send.
const OWNER_FIELDS: Array<[string, string, string]> = [["city", "City of the property", "address-level2"], ["properties", "How many properties", "off"], ["listed", "Listed anywhere now? (Airbnb, VRBO, none)", "off"]]
const PARTNER_FIELDS: Array<[string, string, string]> = [["business", "Business name (if any)", "organization"], ["kind", "What you do (agent, cleaner, concierge, host)", "off"], ["audience", "Who you would refer", "off"]]

export function ApplyForm({ kind }: { kind: "owner" | "partner" }) {
  const extra = kind === "owner" ? OWNER_FIELDS : PARTNER_FIELDS
  const [f, setF, forget] = useKept<Record<string, string>>(`apply-${kind}`, { name: "", email: "", phone: "", message: "", ...Object.fromEntries(extra.map(([k]) => [k, ""])) })
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle")
  const [problem, setProblem] = useState("")
  const [call, setCall] = useState<string | null>(null)
  const missing = [!(f.name ?? "").trim() && "your name", !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test((f.email ?? "").trim()) && "an email address"].filter(Boolean) as string[]
  const form = kind === "owner" ? "owner_application" : "partner_application"
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (missing.length) return
    setState("sending")
    const detail = Object.fromEntries(extra.map(([k]) => [k, (f[k] ?? "").slice(0, 200)]).filter(([, v]) => v))
    const r = await sendForm({ form, name: f.name, email: f.email, phone: f.phone || undefined, message: f.message || undefined, detail })
    if (r.ok) { captureSent(form); forget(); setCall(typeof r.data.call_token === "string" ? r.data.call_token : null); setState("sent") }
    else { setProblem(r.error); setState("error") }
  }
  if (state === "sent") return (
    <div role="status" className="p-8 bg-white border border-gray-200">
      <p className="text-xl font-semibold text-[#0A0A0A] mb-2">Thank you, we have your application.</p>
      <p className="text-gray-700">{kind === "owner" ? "A person on our owner team calls you to talk about your property. We emailed you a copy." : "We read every application and reply by email. We emailed you a copy."}</p>
      {call && <p className="mt-4"><a href={`/call/${call}`} className="inline-block py-3 px-6 bg-[#0A0A0A] text-white font-medium">Pick a time for a call</a></p>}
    </div>)
  const input = "w-full border border-gray-300 p-3 text-sm bg-white"
  return (
    <form onSubmit={submit} method="post" className="bg-white p-6 md:p-8 border border-gray-200 grid gap-4" noValidate>
      <CaptureForm form={form} />
      <div className="grid sm:grid-cols-2 gap-4">
        <label className="text-sm font-medium text-[#0A0A0A]">Full name<input className={`${input} mt-1`} name="name" required autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="text-sm font-medium text-[#0A0A0A]">Email<input id="ap-email" className={`${input} mt-1`} type="email" name="email" required autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
        <AppleRelayNote inputId="ap-email" className="text-xs text-gray-600" />
        <label className="text-sm font-medium text-[#0A0A0A]">Phone (optional)<input className={`${input} mt-1`} type="tel" name="phone" autoComplete="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
        {extra.map(([k, label, ac]) => <label key={k} className="text-sm font-medium text-[#0A0A0A]">{label}<input className={`${input} mt-1`} autoComplete={ac} maxLength={200} value={f[k] ?? ""} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>)}
      </div>
      <label className="text-sm font-medium text-[#0A0A0A]">{kind === "owner" ? "Tell us about the property" : "Anything else we should know"}<textarea className={`${input} mt-1`} rows={4} maxLength={4000} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /></label>
      {state === "error" && <p role="alert" className="text-sm text-red-700">{problem}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={state === "sending" || missing.length > 0} title={state === "sending" ? 'One moment: this is still working.' : missing.length > 0 ? 'Fill in what is listed as missing first.' : undefined} className="py-3 px-6 bg-[#0A0A0A] text-white font-medium disabled:opacity-50">{state === "sending" ? "Sending" : kind === "owner" ? "Apply to list my property" : "Apply to be a partner"}</button>
        {missing.length > 0 && <p className="text-sm text-gray-600">Still needed: {missing.join(" and ")}.</p>}
      </div>
    </form>
  )
}
