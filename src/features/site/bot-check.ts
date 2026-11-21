// The bot check of public forms (Cloudflare Turnstile), asked for when a form is sent, so every form sends a fresh
// one-use answer: after a refusal, after a client-side page change, and on forms that never drew a widget (the prize
// claim did not, so every claim would have been refused in production). The site key comes from the server at run time
// (/api/site-key), never from the build. Without a key (local runs, previews) no check is drawn and the server allows
// the form outside production. The widget shows only when Cloudflare needs the visitor to click.
interface Api { render: (el: HTMLElement, o: Record<string, unknown>) => string; remove: (id: string) => void }
const SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
const WAIT_MS = 30_000
let loading: Promise<Api | null> | null = null
let pendingKey: Promise<string> | null = null

/** The site key the server holds, or '' when it has none. */
export const botKey = (): Promise<string> =>
  (pendingKey ??= fetch("/api/site-key").then((r) => (r.ok ? r.json() : {})).then((d: { turnstile?: string | null }) => d.turnstile ?? "").catch(() => { pendingKey = null; return "" }))

function load(): Promise<Api | null> {
  const w = window as unknown as { turnstile?: Api }
  if (w.turnstile) return Promise.resolve(w.turnstile)
  loading ??= new Promise((resolve) => {
    const s = document.createElement("script")
    s.src = SRC; s.async = true
    s.onload = () => resolve(w.turnstile ?? null)
    s.onerror = () => { loading = null; resolve(null) }
    document.head.appendChild(s)
  })
  return loading
}

/** A fresh one-use bot check answer for this action, or '' (no key, the check could not load, or it timed out). */
export async function botToken(action: string): Promise<string> {
  const key = await botKey()
  if (!key) return ""
  const t = await load()
  if (!t) return ""
  return new Promise<string>((resolve) => {
    const box = document.createElement("div")
    box.setAttribute("data-testid", "bot-check")
    box.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:60;max-width:calc(100vw - 32px)"
    document.body.appendChild(box)
    let id: string | null = null; let done = false
    const finish = (v: string) => {
      if (done) return
      done = true
      if (id) { try { t.remove(id) } catch { /* already gone */ } }
      box.remove()
      resolve(v)
    }
    try {
      id = t.render(box, { sitekey: key, action: action.replace(/[^a-z0-9_-]/gi, "").slice(0, 32), appearance: "interaction-only",
        callback: (token: string) => finish(token), "error-callback": () => finish(""), "timeout-callback": () => finish("") })
    } catch { finish("") }
    setTimeout(() => finish(""), WAIT_MS)
  })
}
