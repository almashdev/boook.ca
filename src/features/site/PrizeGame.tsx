"use client"

import { Suspense, useEffect, useState } from "react"
import { CaptureForm, captureSent } from "@almash/kit/leads/capture"
import { AppleRelayNote } from "@almash/kit/forms/relay-note"
import { sendForm } from "@/features/site/SiteContext"
import { track } from "@/features/site/Beacon"
import { addSeen, GAMES, nextGame, type GameKind } from "@/features/games/rules"
import type { Play } from "@/features/games/types"
import { GAME_LOADERS, gameComponent } from "@almash/kit/games/GameStage"
import { GameTheme, type GameThemeValue } from "@almash/kit/games/theme"
import "@/features/games/games.css"
import { MuteButton, buzz, confetti, play as sfx } from "@almash/kit/fx"

// The prize games (lead capture). Twelve games shown in turn, never the same one twice in a row. Every play wins: the
// database draws the prize before the game starts and the game only shows it. Offered once per browser session after a
// few seconds on the site; closing it keeps it away. The games' code loads only when one opens. The games are the
// kit's (REQ-078); Boook sets only its look and words.
const THEME: GameThemeValue = {
  p: "bkg", primary: "bkg-btn", ghost: "bkg-btn bkg-btn--ghost", mark: "B",
  pack: { brand: <>BOO<b>O</b>K</>, sub: "Discount pack", art: ["City loft", "Lake house", "Weekend away", "Rooftop evening", "Harbour morning", "Family week", "Long stay", "Downtown"] },
  wheel: { slices: ["#000000", "#C9A84C", "#FFFFFF"], text: ["#fff", "#000", "#000"], ring: "#000", hub: "#fff" },
  plinko: { board: "#000", slot: "#2a2a2a", mid: "#C9A84C", hitText: "#C9A84C", disc: "#C9A84C" },
  words: { prize: "discount", off: "off your stay" },
}
const WORDS: Record<GameKind, { title: string; pitch: string }> = {
  wheel: { title: "Spin to win", pitch: "Every spin wins a saving on your first stay." },
  scratch: { title: "Scratch to win", pitch: "Scratch the card. Every card wins a saving." },
  blackjack: { title: "Beat the dealer", pitch: "One quick hand of blackjack. Win or lose, you get a saving." },
  cups: { title: "Find the ball", pitch: "Watch the cups, then pick one. Every cup hides a saving." },
  plinko: { title: "Drop to win", pitch: "Drop the disc. Every slot is a saving." },
  pack: { title: "Rip the pack", pitch: "Tear open the BOOOK pack. The last card is your saving." },
  coin: { title: "Flip to win", pitch: "Call heads or tails. Every flip wins a saving." },
  dice: { title: "Roll to win", pitch: "Roll the dice. Every roll wins a saving." },
  slots: { title: "Pull to win", pitch: "Pull the lever. Every pull lines up a saving." },
  drop: { title: "Prize drop", pitch: "Turn the handle. Every capsule holds a saving." },
  mystery: { title: "Pick a box", pitch: "Three boxes. Every box holds a saving." },
  jar: { title: "Guess the cookies", pitch: "Guess how many cookies are in the jar. Every guess wins a saving." },
}
const COMPONENTS = Object.fromEntries(GAMES.map((g) => [g, gameComponent(g)])) as Record<GameKind, ReturnType<typeof gameComponent>>
const MEMORY = "bk-games"
function memory(): { seen?: GameKind[]; last?: GameKind } { try { return JSON.parse(window.localStorage.getItem(MEMORY) ?? "{}") as { seen?: GameKind[]; last?: GameKind } } catch { return {} } }

export function PrizeGame({ afterSeconds, kinds }: { afterSeconds: number; kinds: string[] }) {
  const [stage, setStage] = useState<"hidden" | "offer" | "playing" | "won" | "claimed">("hidden")
  const [game, setGame] = useState<GameKind>("wheel")
  const [play, setPlay] = useState<Play | null>(null)
  const [f, setF] = useState({ name: "", email: "", consent: false })
  const [error, setError] = useState("")
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(false)
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    const on = GAMES.filter((g) => kinds.includes(g))
    if (!on.length || window.sessionStorage.getItem("bk-game") || document.documentElement.dataset.shell === "app") return
    const forced = new URLSearchParams(window.location.search).get("game") as GameKind | null
    const m = memory()
    const pick = forced && on.includes(forced) ? forced : nextGame({ seen: m.seen, last: m.last, on, r: Math.random }) ?? on[0]!
    const t = window.setTimeout(() => {
      setGame(pick); setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches); setStage("offer")
      void GAME_LOADERS[pick]().catch(() => undefined)
    }, forced ? 0 : afterSeconds * 1000)
    return () => window.clearTimeout(t)
  }, [afterSeconds, kinds])
  const close = () => { window.sessionStorage.setItem("bk-game", "1"); setStage("hidden") }

  const start = async () => {
    setError(""); setBusy(true); track("game_opened")
    const r = await fetch("/api/game", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ game }) })
      .then((x) => x.json() as Promise<Play & { error?: string; off?: boolean }>).catch(() => null)
    setBusy(false)
    if (!r || r.error || r.off) { setError(r?.error ?? "The game could not start. Please try again."); return }
    const m = memory()
    try { window.localStorage.setItem(MEMORY, JSON.stringify({ seen: addSeen(m.seen, game, GAMES.filter((g) => kinds.includes(g))), last: game })) } catch { /* private mode: the rotation starts over */ }
    setPlay(r); setStage("playing")
  }
  const claim = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!f.name.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(f.email.trim())) { setError("Still needed: your first name and an email address."); return }
    setBusy(true); setError("")
    const r = await sendForm({ form: "game_claim", name: f.name, email: f.email, consent_marketing: f.consent, detail: { play_id: play!.play_id, game } })
    setBusy(false)
    if (r.ok) { captureSent("game_claim"); setCode(String(r.data.code ?? "")); setStage("claimed"); window.sessionStorage.setItem("bk-game", "1") } else setError(r.error)
  }
  if (stage === "hidden") return null
  const Game = COMPONENTS[game]

  return (
    <div className="bkg" data-ak-card="" role="dialog" aria-label={WORDS[game].title} data-game={game}>
      <div className="bkg-head">
        <div><p className="bkg-kicker">BOOOK prize game</p><h2 className="bkg-title">{WORDS[game].title}</h2></div>
        <span className="bkg-tools"><MuteButton />
          <button onClick={close} aria-label="Close the prize game" className="bkg-x">&times;</button></span>
      </div>
      <div className="bkg-body" onClickCapture={(e) => { if ((e.target as HTMLElement).closest('[data-testid^="game-"]')) { sfx("tap"); buzz(8) } }}>
        {stage === "offer" && (<>
          <p className="bkg-pitch">{WORDS[game].pitch}</p>
          {error && <p role="alert" className="bkg-err">{error}</p>}
          <button onClick={start} disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} className="bkg-btn bkg-btn--gold bkg-play" data-testid="game-start">{busy ? "Starting..." : "Play now"}</button>
          <p className="bkg-fine">One play a visit. Every play wins; the chances of each prize differ.</p>
        </>)}
        {stage === "playing" && play && (
          <GameTheme value={THEME}><Suspense fallback={<p className="bkg-live">Getting the game ready...</p>}>
            <Game prize={play.prize} prizes={play.prizes} reduced={reduced} onReveal={() => { sfx("reveal"); buzz(24); confetti({ colors: ["#C9A84C", "#FFFFFF", "#F0DFA0", "#0A0A0A"], count: 80, y: 0.55 }); setStage("won") }} />
          </Suspense></GameTheme>
        )}
        {stage === "won" && play && (
          <form onSubmit={claim} method="post" className="bkg-form" noValidate>
            <CaptureForm form="game_claim" />
            <p className="bkg-prize">You won <strong>{play.prize.label}</strong></p>
            <p className="bkg-fine">Tell us where to send your code.</p>
            <label className="bkg-field">First name<input name="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="given-name" /></label>
            <label className="bkg-field">Email<input id="pg-email" name="email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" /></label>
            <AppleRelayNote inputId="pg-email" className="bkg-note" />
            <label className="bkg-check"><input type="checkbox" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} /> Send me BOOOK offers by email. Unsubscribe any time.</label>
            {error && <p role="alert" className="bkg-err">{error}</p>}
            <button disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} className="bkg-btn bkg-play">{busy ? "Sending..." : "Email my code"}</button>
          </form>
        )}
        {stage === "claimed" && (
          <div className="bkg-done" role="status">
            <p className="bkg-prize">Your code</p>
            <p className="bkg-codebox"><strong>{code}</strong></p>
            <p className="bkg-fine">It is in your inbox too. Quote it in your stay request and we take it off your first stay.</p>
            <button onClick={close} className="bkg-btn bkg-btn--ghost bkg-play">Close</button>
          </div>
        )}
      </div>
    </div>
  )
}
