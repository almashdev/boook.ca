"use client"

import { phoneWords } from "@/lib/phone"
import { createContext, useContext, type AnchorHTMLAttributes, type ReactNode } from "react"
import { botToken } from "@/features/site/bot-check"

// What the public pages read from settings: the desk address, the shared phone line (empty hides the buttons) and the
// reply promise. Set once by the site layout.
export interface FeeTier { from: number; to: number | null; pct: number }
export interface SiteFacts { contactEmail: string; phone: string | null; /** the shared number is on WhatsApp (0297) */ whatsapp: boolean; replyPromise: string | null; feeTiers: FeeTier[]; calculator: { property: Record<string, number> }; cleaningFeeTo: string; /** gift cards are for sale (0280) */ gifts: boolean }
export const tierLabel = (t: FeeTier): string => (t.to === null ? `${t.from}+` : t.to === t.from ? String(t.from) : `${t.from} to ${t.to}`)
const Ctx = createContext<SiteFacts>({ contactEmail: "hello@boook.ca", phone: null, whatsapp: false, replyPromise: null, feeTiers: [], calculator: { property: {} }, cleaningFeeTo: "boook", gifts: false })
export const useSite = () => useContext(Ctx)
export function SiteProvider({ value, children }: { value: SiteFacts; children: ReactNode }) { return <Ctx.Provider value={value}>{children}</Ctx.Provider> }

/** A WhatsApp link to the shared line. Renders nothing until the number is in settings and an Admin says it is on WhatsApp. */
export function WhatsApp({ children, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  const { phone, whatsapp } = useSite()
  if (!phone || !whatsapp) return null
  return <a href={`https://wa.me/${phone.replace(/\D/g, "")}`} {...rest}>{children}</a>
}

/** Call and Text on the shared Almash line (one number for every business, read from the hub). Renders nothing until
 *  the hub has provided the number. `from` is always the shared line; there are no per-person numbers. */
export function LineButtons({ className = "", label = true }: { className?: string; label?: boolean }) {
  const { phone } = useSite()
  if (!phone) return null
  const shown = phoneWords(phone)
  return (
    <div className={`flex flex-wrap gap-3 ${className}`} data-testid="line-buttons">
      <a href={`tel:${phone}`} className="px-5 py-3 bg-[#0A0A0A] text-white font-medium">Call {label ? shown : ""}</a>
      <a href={`sms:${phone}`} className="px-5 py-3 border border-[#0A0A0A] text-[#0A0A0A] font-medium">Text us</a>
      <WhatsApp target="_blank" rel="noopener noreferrer" className="px-5 py-3 border border-[#0A0A0A] text-[#0A0A0A] font-medium">WhatsApp</WhatsApp>
    </div>
  )
}

/** Where this visit came from (first page of the visit): campaign tags, ad click ids, the referring site and the
 *  landing page. Kept for the visit only and sent with any form, so every lead carries its source. */
const ORIGIN_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "gclid", "fbclid"]
export function visitOrigin(): Record<string, string> {
  try {
    const kept = sessionStorage.getItem("bk-origin")
    if (kept) return JSON.parse(kept) as Record<string, string>
    const q = new URLSearchParams(window.location.search), o: Record<string, string> = {}
    for (const k of ORIGIN_KEYS) { const v = q.get(k); if (v) o[k] = v.slice(0, 120) }
    if (document.referrer && !document.referrer.startsWith(window.location.origin)) o.referrer = document.referrer.slice(0, 120)
    o.landing = window.location.pathname.slice(0, 120)
    sessionStorage.setItem("bk-origin", JSON.stringify(o))
    return o
  } catch { return {} }
}

/** The answer takes the form's place and the page gets shorter: this ref keeps the answer on the screen. */
export const toView = (el: HTMLElement | null) => { el?.scrollIntoView({ block: "center" }) }

/** Posts one of the public forms with a fresh bot check answer. Returns the server's own words on a refusal. */
export async function sendForm(body: Record<string, unknown>): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; error: string }> {
  const turnstile = await botToken(typeof body.form === "string" ? body.form : "form")
  try {
    const res = await fetch("/api/capture", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, turnstile, path: window.location.pathname, origin: visitOrigin() }) })
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
    if (res.ok) return { ok: true, data }
    return { ok: false, error: typeof data.error === "string" ? data.error : "Something went wrong on our side. Please try again in a moment." }
  } catch {
    return { ok: false, error: "We could not reach the site. Check your connection and try again. What you typed is still here." }
  }
}
