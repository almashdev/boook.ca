"use client"

import Script from "next/script"
import { useSite } from "@/features/site/SiteContext"

/** The Cloudflare Turnstile check on public forms. Shown only when a site key is configured. */
export function Turnstile() {
  const { turnstileKey } = useSite()
  if (!turnstileKey) return null
  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" />
      <div className="cf-turnstile" data-sitekey={turnstileKey} data-size="flexible" />
    </>
  )
}
