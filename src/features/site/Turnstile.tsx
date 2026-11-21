"use client"

import Script from "next/script"
import { useEffect, useState } from "react"

let pending: Promise<string | null> | null = null
/** The site key comes from the server when the page loads, never from the build, so one image serves every env. */
const siteKey = (): Promise<string | null> =>
  (pending ??= fetch("/api/site-key").then((r) => (r.ok ? r.json() : { turnstile: null })).then((d: { turnstile?: string | null }) => d.turnstile ?? null).catch(() => null))

/** The Cloudflare Turnstile check on public forms. Shown only when a site key is configured. */
export function Turnstile() {
  const [key, setKey] = useState<string | null>(null)
  useEffect(() => { let live = true; void siteKey().then((k) => { if (live) setKey(k) }); return () => { live = false } }, [])
  if (!key) return null
  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" />
      <div className="cf-turnstile" data-sitekey={key} data-size="flexible" />
    </>
  )
}
