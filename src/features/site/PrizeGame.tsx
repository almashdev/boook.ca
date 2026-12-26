"use client"

import { Suspense, useEffect, useState } from "react"
import { usePathname } from "next/navigation"
import { CaptureForm, captureSent } from "@almash/kit/leads/capture"
import { AppleRelayNote } from "@almash/kit/forms/relay-note"
import { sendForm } from "@/features/site/SiteContext"
import { track } from "@/features/site/Beacon"
import { addSeen, GAMES, gameStaysAway, nextGame, type GameKind } from "@/features/games/rules"
import type { Play } from "@/features/games/types"
import { claimMissing, GAME_LOOK, GAME_TEXT as T, GAME_WORDS as WORDS } from "@/features/games/words"
import { GAME_LOADERS, gameComponent } from "@almash/kit/games/GameStage"
import { GameTheme, type GameThemeValue } from "@almash/kit/games/theme"
import "@/features/games/games.css"
import { MuteButton, buzz, confetti, play as sfx } from "@almash/kit/fx"

// The prize games (lead capture). Twelve games shown in turn, never the same one twice in a row. Every play wins: the
// database draws the prize before the game starts and the game only shows it. Offered once per browser session after a
// few seconds on the site; closing it keeps it away. The games' code loads only when one opens. The games are the
// kit's (REQ-078); Boook sets only its look and words.
const THEME: GameThemeValue = {
  p: "bkg", primary: "bkg-btn", ghost: "bkg-btn bkg-btn--ghost", mark: GAME_LOOK.mark,
  pack: { brand: <>BOO<b>O</b>K</>, ...GAME_LOOK.pack },
  wheel: { slices: ["#000000", "#C9A84C", "#FFFFFF"], text: ["#fff", "#000", "#000"], ring: "#000", hub: "#fff" },
  plinko: { board: "#000", slot: "#2a2a2a", mid: "#C9A84C", hitText: "#C9A84C", disc: "#C9A84C" },
  words: { prize: GAME_LOOK.prize, off: GAME_LOOK.off },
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

  const away = gameStaysAway(usePathname() ?? "/")
  useEffect(() => {
    if (away) return
    const on = GAMES.filter((g) => kinds.includes(g))
    // never over a document somebody reads and signs
    if (window.location.pathname.startsWith("/sign/")) return
    if (!on.length || window.sessionStorage.getItem("bk-game") || document.documentElement.dataset.shell === "app") return
    const forced = new URLSearchParams(window.location.search).get("game") as GameKind | null
    const m = memory()
    const pick = forced && on.includes(forced) ? forced : nextGame({ seen: m.seen, last: m.last, on, r: Math.random }) ?? on[0]!
    const t = window.setTimeout(() => {
      setGame(pick); setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches); setStage("offer")
      void GAME_LOADERS[pick]().catch(() => undefined)
    }, forced ? 0 : afterSeconds * 1000)
    return () => window.clearTimeout(t)
  }, [afterSeconds, kinds, away])
  const close = () => { window.sessionStorage.setItem("bk-game", "1"); setStage("hidden") }

  const start = async () => {
    setError(""); setBusy(true); track("game_opened")
    const r = await fetch("/api/game", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ game }) })
      .then((x) => x.json() as Promise<Play & { error?: string; off?: boolean }>).catch(() => null)
    setBusy(false)
    if (!r || r.error || r.off) { setError(r?.error ?? T.failed); return }
    const m = memory()
    try { window.localStorage.setItem(MEMORY, JSON.stringify({ seen: addSeen(m.seen, game, GAMES.filter((g) => kinds.includes(g))), last: game })) } catch { /* private mode: the rotation starts over */ }
    setPlay(r); setStage("playing")
  }
  const claim = async (e: React.FormEvent) => {
    e.preventDefault()
    const missing = claimMissing(f)
    if (missing) { setError(missing); return }
    setBusy(true); setError("")
    const r = await sendForm({ form: "game_claim", name: f.name, email: f.email, consent_marketing: f.consent, detail: { play_id: play!.play_id, game } })
    setBusy(false)
    if (r.ok) { captureSent("game_claim"); setCode(String(r.data.code ?? "")); setStage("claimed"); window.sessionStorage.setItem("bk-game", "1") } else setError(r.error)
  }
  if (stage === "hidden" || (away && stage === "offer")) return null
  const Game = COMPONENTS[game]

  return (
    <div className="bkg" data-ak-card="" role="dialog" aria-label={WORDS[game].title} data-game={game}>
      <div className="bkg-head">
        <div><p className="bkg-kicker">{T.kicker}</p><h2 className="bkg-title">{WORDS[game].title}</h2></div>
        <span className="bkg-tools"><MuteButton />
          <button onClick={close} aria-label="Close the prize game" className="bkg-x">&times;</button></span>
      </div>
      <div className="bkg-body" onClickCapture={(e) => { if ((e.target as HTMLElement).closest('[data-testid^="game-"]')) { sfx("tap"); buzz(8) } }}>
        {stage === "offer" && (<>
          <p className="bkg-pitch">{WORDS[game].pitch}</p>
          {error && <p role="alert" className="bkg-err">{error}</p>}
          <button onClick={start} disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} className="bkg-btn bkg-btn--gold bkg-play" data-testid="game-start">{busy ? T.starting : T.start}</button>
          <p className="bkg-fine">{T.rules}</p>
        </>)}
        {stage === "playing" && play && (
          <GameTheme value={THEME}><Suspense fallback={<p className="bkg-live">{T.loading}</p>}>
            <Game prize={play.prize} prizes={play.prizes} reduced={reduced} onReveal={() => { sfx("reveal"); buzz(24); confetti({ colors: ["#C9A84C", "#FFFFFF", "#F0DFA0", "#0A0A0A"], count: 80, y: 0.55 }); setStage("won") }} />
          </Suspense></GameTheme>
        )}
        {stage === "won" && play && (
          <form onSubmit={claim} method="post" className="bkg-form" noValidate>
            <CaptureForm form="game_claim" />
            <p className="bkg-prize">{T.won} <strong>{play.prize.label}</strong></p>
            <p className="bkg-fine">{T.where}</p>
            <label className="bkg-field">{T.name}<input name="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="given-name" /></label>
            <label className="bkg-field">{T.email}<input id="pg-email" name="email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" /></label>
            <AppleRelayNote inputId="pg-email" className="bkg-note" />
            <label className="bkg-check"><input type="checkbox" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} /> {T.offers}</label>
            {error && <p role="alert" className="bkg-err">{error}</p>}
            <button disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} className="bkg-btn bkg-play">{busy ? T.sending : T.send}</button>
          </form>
        )}
        {stage === "claimed" && (
          <div className="bkg-done" role="status">
            <p className="bkg-prize">{T.code}</p>
            <p className="bkg-codebox"><strong>{code}</strong></p>
            <p className="bkg-fine">{T.after}</p>
            <button onClick={close} className="bkg-btn bkg-btn--ghost bkg-play">Close</button>
          </div>
        )}
      </div>
    </div>
  )
}
