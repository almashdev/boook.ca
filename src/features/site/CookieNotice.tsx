"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { track } from "@/features/site/Beacon"

// The cookie notice. This site sets no advertising or third-party cookies; the choice is kept in this browser and a
// record of it (no name, no address) is stored so we can show what was chosen and when.
const KEY = "bk-cookie-choice"
export function CookieNotice() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    let seen = true
    try { seen = !!window.localStorage.getItem(KEY) } catch { /* storage is off: no notice, nothing is stored */ }
    if (seen) return
    const t = window.setTimeout(() => setOpen(true), 600)
    return () => window.clearTimeout(t)
  }, [])
  if (!open) return null
  const choose = (choice: "essential" | "all") => { try { window.localStorage.setItem(KEY, choice) } catch { /* fine */ } track("cookie_choice", { choice }); setOpen(false) }
  return (
    <div role="region" aria-label="Cookie notice" className="fixed bottom-0 inset-x-0 z-[140] bg-[#0A0A0A] text-white px-4 py-3">
      <div className="container mx-auto max-w-5xl flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm max-w-2xl">We use what is needed to run the site and our own visit counts. We use no advertising cookies. <Link href="/privacy" className="underline">Privacy</Link></p>
        <div className="flex gap-2">
          <button onClick={() => choose("essential")} className="px-4 py-2 border border-white text-sm font-medium">Needed only</button>
          <button onClick={() => choose("all")} className="px-4 py-2 bg-[#C9A84C] text-[#0A0A0A] text-sm font-bold">OK</button>
        </div>
      </div>
    </div>
  )
}
