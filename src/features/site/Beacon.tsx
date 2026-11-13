"use client"

import { useEffect } from "react"
import { usePathname } from "next/navigation"

// The first-party beacon: one small POST per page view to this site's own /api/track. No cookies, no third parties.
export function track(k: string) {
  try {
    const q = new URLSearchParams(window.location.search)
    const utm = Object.fromEntries(["source", "medium", "campaign"].map((n) => [n, q.get(`utm_${n}`)]).filter(([, v]) => v))
    navigator.sendBeacon?.("/api/track", new Blob([JSON.stringify({ k, path: window.location.pathname, ref: document.referrer && !document.referrer.startsWith(window.location.origin) ? document.referrer : "", utm })], { type: "application/json" }))
  } catch { /* never in the way of the page */ }
}
export function Beacon() {
  const path = usePathname()
  useEffect(() => { track("page_view") }, [path])
  return null
}
