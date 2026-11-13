"use client"

import { useEffect, useState } from "react"
import { sendForm } from "@/features/site/SiteContext"
import { track } from "@/features/site/Beacon"

// The prize wheel (lead capture). Every play wins: the database draws the prize before the wheel turns and the wheel
// only shows it. Offered once per browser session after a few seconds on the site; closing it keeps it away.
interface Play { play_id: string; prize: string; prize_id: string; slices: Array<{ id: string; label: string }> }
export function PrizeGame({ afterSeconds }: { afterSeconds: number }) {
  const [stage, setStage] = useState<"hidden" | "offer" | "spinning" | "won" | "claimed">("hidden")
  const [play, setPlay] = useState<Play | null>(null)
  const [f, setF] = useState({ name: "", email: "", consent: false })
  const [error, setError] = useState("")
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (window.sessionStorage.getItem("bk-game")) return
    const t = window.setTimeout(() => setStage("offer"), afterSeconds * 1000)
    return () => window.clearTimeout(t)
  }, [afterSeconds])
  const close = () => { window.sessionStorage.setItem("bk-game", "1"); setStage("hidden") }

  const spin = async () => {
    setError(""); setBusy(true); track("game_opened")
    const r = await fetch("/api/game", { method: "POST" }).then((x) => x.json() as Promise<Play & { error?: string; off?: boolean }>).catch(() => null)
    setBusy(false)
    if (!r || r.error || r.off) { setError(r?.error ?? "The game could not start. Please try again."); return }
    setPlay(r); setStage("spinning")
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    window.setTimeout(() => setStage("won"), reduce ? 0 : 2600)
  }
  const claim = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!f.name.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(f.email.trim())) { setError("Still needed: your first name and an email address."); return }
    setBusy(true); setError("")
    const r = await sendForm({ form: "game_claim", name: f.name, email: f.email, consent_marketing: f.consent, detail: { play_id: play!.play_id } }, e.target as HTMLFormElement)
    setBusy(false)
    if (r.ok) { setCode(String(r.data.code ?? "")); setStage("claimed"); window.sessionStorage.setItem("bk-game", "1") } else setError(r.error)
  }
  if (stage === "hidden") return null
  const idx = play ? Math.max(0, play.slices.findIndex((s) => s.id === play.prize_id)) : 0
  const n = play?.slices.length ?? 3
  const turn = play ? 360 * 4 + (360 - (idx * 360) / n - 180 / n) : 0

  return (
    <div className="fixed bottom-6 left-6 z-[150] w-[min(22rem,calc(100vw-3rem))] bg-white border border-[#0A0A0A] shadow-2xl" role="dialog" aria-label="Prize wheel">
      <div className="bg-[#0A0A0A] text-white px-4 py-3 flex items-center justify-between">
        <span className="font-bold tracking-widest text-sm">BOO<span className="text-[#C9A84C]">O</span>K PRIZE WHEEL</span>
        <button onClick={close} aria-label="Close the prize wheel" className="text-white/70 hover:text-white text-xl leading-none">&times;</button>
      </div>
      <div className="p-4">
        {stage === "offer" && (<>
          <p className="font-semibold text-[#0A0A0A] mb-1">Spin once. Every spin wins.</p>
          <p className="text-sm text-gray-600 mb-3">Win a saving on your first stay with us.</p>
          {error && <p role="alert" className="text-sm text-red-600 mb-2">{error}</p>}
          <button onClick={spin} disabled={busy} className="w-full py-2.5 bg-[#C9A84C] text-[#0A0A0A] font-bold disabled:opacity-50">{busy ? "Starting..." : "Spin the wheel"}</button>
        </>)}
        {(stage === "spinning" || stage === "won") && play && (<>
          <div className="relative mx-auto mb-3 h-40 w-40">
            <div className="absolute left-1/2 -top-1 z-10 h-0 w-0 -translate-x-1/2 border-x-8 border-t-[14px] border-x-transparent border-t-[#0A0A0A]" aria-hidden="true" />
            <div className="h-40 w-40 rounded-full border-4 border-[#0A0A0A]" aria-hidden="true"
              style={{ background: `conic-gradient(${play.slices.map((_, i) => `${["#C9A84C", "#E8E0D4", "#0A0A0A"][i % 3]} ${(i * 360) / n}deg ${((i + 1) * 360) / n}deg`).join(", ")})`, transform: `rotate(${turn}deg)`, transition: stage === "spinning" ? "transform 2.5s cubic-bezier(.2,.8,.2,1)" : "none" }} />
          </div>
          {stage === "won" && (
            <form onSubmit={claim} className="flex flex-col gap-2" noValidate>
              <p className="font-semibold text-[#0A0A0A]" role="status">You won {play.prize}.</p>
              <label htmlFor="pg-name" className="text-xs font-medium text-gray-500">First name</label>
              <input id="pg-name" autoComplete="given-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className="border border-gray-200 p-2 text-sm" />
              <label htmlFor="pg-email" className="text-xs font-medium text-gray-500">Email for your code</label>
              <input id="pg-email" type="email" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className="border border-gray-200 p-2 text-sm" />
              <label className="flex items-start gap-2 text-xs text-gray-600"><input type="checkbox" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} className="mt-0.5" /><span>Email me BOOOK offers. Optional.</span></label>
              {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
              <button type="submit" disabled={busy} className="py-2.5 bg-[#0A0A0A] text-white font-medium disabled:opacity-50">{busy ? "Saving..." : "Get my code"}</button>
            </form>
          )}
        </>)}
        {stage === "claimed" && (<div role="status">
          <p className="font-semibold text-[#0A0A0A] mb-1">Your code: <span className="text-[#C9A84C]">{code}</span></p>
          <p className="text-sm text-gray-600 mb-3">It is in your email too. Add it to your stay request message and we apply it to your offer.</p>
          <button onClick={close} className="w-full py-2.5 border border-gray-200 text-gray-700">Close</button>
        </div>)}
      </div>
    </div>
  )
}
