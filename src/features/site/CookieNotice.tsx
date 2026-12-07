"use client"

import "@almash/kit/ui/cookie-bar.css"
import { CookieBar } from "@almash/kit/ui/cookie-bar"
import { track } from "@/features/site/Beacon"

// The cookie notice is the kit's one compact bar (REQ-096). This site sets no advertising or third-party cookies; the
// choice is kept in this browser and a record of it (no name, no address) is stored so we can show what was chosen and when.
const KEY = "bk-cookie-choice"
const read = () => { try { return window.localStorage.getItem(KEY) } catch { return "storage is off: no notice, nothing is stored" } }
export function CookieNotice() {
  return <CookieBar text="We use what is needed to run the site and our own visit counts. No advertising cookies."
    decided={() => read() !== null}
    onChoice={(c) => { try { window.localStorage.setItem(KEY, c === "all" ? "all" : "essential") } catch { /* fine */ } track("cookie_choice", { choice: c === "all" ? "all" : "essential" }) }}
    privacyHref="/privacy" />
}
