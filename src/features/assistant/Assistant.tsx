"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState } from "react"

const btn = "btn btn--primary rounded-none! px-4 py-2 bg-[var(--black)] text-[var(--white)] text-sm font-medium touch-manipulation transition-transform duration-150 ease-in-out active:scale-[0.97] disabled:opacity-60"
type Reply = { id: number; text: string; provider: string; sources: Array<{ slug: string; title: string }> }
// The floating staff assistant: one question at a time, answered from the staff guide, with the sections it used. On a phone
// its button lay on top of other buttons: there the portal's menu opens it (PortalNav.tsx).
export const openAssistant = () => window.dispatchEvent(new Event("boook:ask"))
export function Assistant() {
  const route = usePathname() ?? "/staff"
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [reply, setReply] = useState<Reply | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [rated, setRated] = useState(false)
  const box = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { const on = () => setOpen(true); window.addEventListener("boook:ask", on); return () => window.removeEventListener("boook:ask", on) }, [])
  async function send(e: React.FormEvent) {
    e.preventDefault()
    const question = box.current?.value.trim() ?? ""
    if (question.length < 2) { setError("Write your question in a few words."); return }
    setBusy(true); setError(null); setRated(false)
    try {
      const r = await fetch("/api/staff/assistant", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question, route: route.replace(/[0-9a-f-]{36}/g, "[id]") }) })
      const d = await r.json().catch(() => ({}))
      if (r.ok) setReply(d as Reply); else setError(typeof d.error === "string" ? d.error : "The assistant could not answer. Try again.")
    } catch { setError("We could not reach the site. Your question is still here.") } finally { setBusy(false) }
  }
  const rate = (yes: boolean) => { if (!reply) return; setRated(true); void fetch("/api/staff/assistant", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: reply.id, helpful: yes }) }) }
  return (
    <div data-stuck-ui>
      {open && (
        <section role="dialog" aria-label="Staff assistant" data-testid="assistant-panel" className="fixed z-40 bottom-[calc(var(--portal-bar,0px)+1rem)] lg:bottom-[calc(var(--portal-bar,0px)+5rem)] right-4 left-4 sm:left-auto sm:w-96 max-h-[70dvh] overflow-y-auto overscroll-contain bg-[var(--bg)] text-[var(--text)] border border-[rgb(0_0_0/0.12)] p-4 shadow-lg origin-bottom-right">
          <div className="flex items-center justify-between gap-2 mb-2"><h2 className="font-bold">Ask the guide</h2><button type="button" onClick={() => setOpen(false)} className="text-sm underline min-h-11 px-2" aria-label="Close the assistant">Close</button></div>
          <form onSubmit={send} className="grid gap-2">
            <label className="text-sm">Your question<textarea ref={box} name="question" rows={3} maxLength={500} enterKeyHint="send" className="border border-[rgb(0_0_0/0.12)] p-2 text-base bg-[var(--bg)] w-full block mt-1" placeholder="How do I release a deposit hold?" /></label>
            <button className={btn} disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} aria-busy={busy}>{busy ? "Looking it up" : "Ask"}</button>
          </form>
          {error && <p role="alert" className="text-sm mt-2">{error}</p>}
          {reply && <div className="mt-3 text-sm" aria-live="polite">
            <p>{reply.text}</p>
            {reply.sources.length > 0 && <ul className="mt-2 list-disc pl-5">{reply.sources.map((s) => <li key={s.slug}><Link className="underline" href={`/staff/guide#${s.slug}`}>{s.title}</Link></li>)}</ul>}
            {!rated ? <p className="mt-2 flex gap-3">Did this help? <button type="button" className="underline" onClick={() => rate(true)}>Yes</button><button type="button" className="underline" onClick={() => rate(false)}>No</button></p> : <p className="mt-2">Thanks. It helps us fix the guide.</p>}
          </div>}
        </section>
      )}
      <button type="button" data-testid="assistant-open" className={`fixed! z-[38] bottom-[calc(var(--portal-bar,0px)+1rem)] right-4 min-h-11 min-w-11 max-lg:hidden! ${btn} shadow-lg`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>{open ? "Hide" : "Ask"}</button>
    </div>
  )
}
