"use client"

import { createContext, useContext, type AnchorHTMLAttributes, type ReactNode } from "react"

// What the public pages read from settings: the desk address, the shared phone line (empty hides the buttons) and the
// reply promise. Set once by the site layout.
export interface FeeTier { from: number; to: number | null; pct: number }
export interface SiteFacts { contactEmail: string; phone: string | null; replyPromise: string | null; turnstileKey: string | null; feeTiers: FeeTier[]; calculator: { property: Record<string, number>; vehicle: Record<string, number> } }
export const tierLabel = (t: FeeTier): string => (t.to === null ? `${t.from}+` : t.to === t.from ? String(t.from) : `${t.from} to ${t.to}`)
const Ctx = createContext<SiteFacts>({ contactEmail: "hello@boook.ca", phone: null, replyPromise: null, turnstileKey: null, feeTiers: [], calculator: { property: {}, vehicle: {} } })
export const useSite = () => useContext(Ctx)
export function SiteProvider({ value, children }: { value: SiteFacts; children: ReactNode }) { return <Ctx.Provider value={value}>{children}</Ctx.Provider> }

/** A WhatsApp link to the shared line. Renders nothing until the number is in settings. */
export function WhatsApp({ children, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  const { phone } = useSite()
  if (!phone) return null
  return <a href={`https://wa.me/${phone.replace(/\D/g, "")}`} {...rest}>{children}</a>
}

/** Posts one of the public forms. Returns the server's own words on a refusal. */
export async function sendForm(body: Record<string, unknown>, form?: HTMLFormElement | null): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; error: string }> {
  const turnstile = form ? (new FormData(form).get("cf-turnstile-response") as string | null) : null
  try {
    const res = await fetch("/api/capture", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, turnstile, path: window.location.pathname }) })
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
    if (res.ok) return { ok: true, data }
    return { ok: false, error: typeof data.error === "string" ? data.error : "Something went wrong on our side. Please try again in a moment." }
  } catch {
    return { ok: false, error: "We could not reach the site. Check your connection and try again. What you typed is still here." }
  }
}
