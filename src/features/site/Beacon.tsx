"use client"

import { useEffect } from "react"
import { usePathname } from "next/navigation"
import { describeThrown } from "@almash/kit/client-error"
import { visitPage } from "@almash/kit/live-map/visits"

// The first-party beacon: one small POST per page view to this site's own /api/track. No cookies, no third parties.
export function track(k: string, extra: Record<string, string> = {}) {
  try {
    const q = new URLSearchParams(window.location.search)
    const utm = Object.fromEntries(["source", "medium", "campaign"].map((n) => [n, q.get(`utm_${n}`)]).filter(([, v]) => v))
    navigator.sendBeacon?.("/api/track", new Blob([JSON.stringify({ k, path: window.location.pathname, ref: document.referrer && !document.referrer.startsWith(window.location.origin) ? document.referrer : "", utm, ...extra })], { type: "application/json" }))
  } catch { /* never in the way of the page */ }
}
export function Beacon() {
  const path = usePathname()
  useEffect(() => { track("page_view"); visitPage() }, [path])   // visitPage: the Live map, with a sign of life every 45 seconds
  // errors in the visitor's browser reach Admin, Site health (the message only, never what was typed)
  useEffect(() => {
    let sent = 0
    const report = (m: string, stack?: string) => { if (sent++ < 3) track("client_error", { message: m.slice(0, 300), stack: (stack ?? "").slice(0, 2000) }) }
    const onError = (e: ErrorEvent) => report(e.message, (e.error as Error | null)?.stack), onReject = (e: PromiseRejectionEvent) => report(describeThrown(e.reason), (e.reason as Error | null)?.stack)
    window.addEventListener("error", onError); window.addEventListener("unhandledrejection", onReject)
    return () => { window.removeEventListener("error", onError); window.removeEventListener("unhandledrejection", onReject) }
  }, [])
  return null
}
