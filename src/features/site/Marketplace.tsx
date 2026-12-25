"use client"

import { torontoToday } from "@/lib/toronto-day"
import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { SlidersHorizontal } from "lucide-react"
import { MARKETS, NO_FILTERS, SORTS, activeCount, amenityOptions, closest, filterCards, filterQuery, type Filters, type ListCard } from "@/lib/cards"
import { PlaceCard } from "@/features/site/PlaceCard"

const box = "mt-1 block w-full h-11 min-w-0 border border-gray-300 bg-white px-2"
const label = "block min-w-0 text-xs font-medium text-gray-600"
const PAGE = 24
const num = (v: string): number | null => (/^\d{1,6}$/.test(v) ? Number(v) : null)

// The /book marketplace. The filters live in the web address (src/lib/cards.ts), so a search can be shared, reloaded and
// reached from the home page; the database says which places are taken on the dates (/api/open-dates).
export function Marketplace({ listings, categories, initial, initialTaken }: { listings: ListCard[]; categories: Array<{ id: string; label: string }>; initial: Filters; initialTaken: string[] }) {
  const [f, setF] = useState(initial)
  const [taken, setTaken] = useState({ key: `${initial.from}/${initial.to}`, slugs: initialTaken, error: "" })
  const [open, setOpen] = useState(false)
  const [more, setMore] = useState(1)
  const set = (p: Partial<Filters>) => { setF((x) => ({ ...x, ...p })); setMore(1) }
  const tabs = [{ value: "all", label: "All" }, ...categories.filter((c) => listings.some((l) => l.category === c.id)).map((c) => ({ value: c.id, label: c.label }))]
  const am = useMemo(() => amenityOptions(f.type === "all" ? listings : listings.filter((l) => l.category === f.type)), [listings, f.type])
  const today = torontoToday(), dated = !!f.from && f.to > f.from, key = dated ? `${f.from}/${f.to}` : "/"

  useEffect(() => { window.history.replaceState(window.history.state, "", `/book${filterQuery(f)}`) }, [f])
  useEffect(() => {
    if (key === "/" || key === taken.key) return
    const ctl = new AbortController(), [from, to] = key.split("/")
    const t = window.setTimeout(() => {
      fetch(`/api/open-dates?from=${from}&to=${to}`, { signal: ctl.signal }).then(async (r) => { const j = (await r.json()) as { taken?: string[]; error?: string }; setTaken({ key, slugs: j.taken ?? [], error: j.error ?? "" }) })
        .catch((e: Error) => { if (e.name !== "AbortError") setTaken({ key, slugs: [], error: "We could not check the calendars. Each place still shows its free nights." }) })
    }, 250)
    return () => { ctl.abort(); window.clearTimeout(t) }
  }, [key, taken.key])
  const checking = dated && taken.key !== key
  const gone = useMemo(() => new Set(dated && taken.key === key ? taken.slugs : []), [dated, key, taken])
  const hits = useMemo(() => filterCards(listings, f, gone), [listings, f, gone])
  const near = useMemo(() => (hits.length ? [] : closest(listings, f, gone)), [hits.length, listings, f, gone])
  const active = activeCount(f), query = filterQuery({ ...NO_FILTERS, from: dated ? f.from : "", to: dated ? f.to : "", guests: f.guests })
  const clear = () => set({ ...NO_FILTERS, sort: f.sort })

  return (
    <>
      <div className="bg-white border-b border-gray-200" data-testid="filters">
        <div className="container mx-auto px-4 sm:px-6 py-4">
          <div className="grid grid-cols-2 md:grid-cols-[1fr_1fr_6rem_1fr_auto] gap-3 items-end">
            <label className={label}>Check-in<input type="date" min={today} value={f.from} onChange={(e) => set({ from: e.target.value, to: f.to > e.target.value ? f.to : "" })} className={box} suppressHydrationWarning /></label>
            <label className={label}>Check-out<input type="date" min={f.from || today} value={f.to} onChange={(e) => set({ to: e.target.value })} className={box} suppressHydrationWarning /></label>
            <label className={label}>Guests<input type="number" inputMode="numeric" min={1} max={500} value={f.guests} onChange={(e) => set({ guests: Math.min(500, Math.max(1, Number(e.target.value) || 1)) })} className={box} /></label>
            <label className={label}>Where<select value={f.city} onChange={(e) => set({ city: e.target.value })} className={box}>{MARKETS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select></label>
            <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="more-filters" className="col-span-2 md:col-span-1 h-11 px-4 inline-flex items-center justify-center gap-2 border border-[#0A0A0A] text-sm font-medium"><SlidersHorizontal className="w-4 h-4" aria-hidden="true" />Filters{active ? ` (${active})` : ""}</button>
          </div>
          <div id="more-filters" hidden={!open} className="pt-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <label className={label}>Lowest price ($)<input type="text" inputMode="numeric" value={f.min ?? ""} onChange={(e) => set({ min: num(e.target.value) })} className={box} /></label>
              <label className={label}>Highest price ($)<input type="text" inputMode="numeric" value={f.max ?? ""} onChange={(e) => set({ max: num(e.target.value) || null })} className={box} /></label>
              <label className={label}>Bedrooms<select value={f.beds} onChange={(e) => set({ beds: Number(e.target.value) })} className={box}><option value={0}>Any</option>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} or more</option>)}</select></label>
              <label className={label}>Sort by<select value={f.sort} onChange={(e) => set({ sort: e.target.value })} className={box}>{SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select></label>
            </div>
            {am.length > 0 && <fieldset className="mt-4"><legend className="text-xs font-medium text-gray-600 mb-2">Must have</legend><div className="flex flex-wrap gap-2">
              {am.map((a) => { const on = f.am.includes(a); return <button key={a} type="button" aria-pressed={on} onClick={() => set({ am: on ? f.am.filter((x) => x !== a) : [...f.am, a].slice(0, 8) })} className={`min-h-11 px-4 text-sm border ${on ? "bg-[#0A0A0A] text-white border-[#0A0A0A]" : "bg-white border-gray-300"}`}>{a}</button> })}</div></fieldset>}
          </div>
        </div>
        <div className="container mx-auto px-4 sm:px-6 border-t border-gray-100"><div className="flex overflow-x-auto" role="group" aria-label="What to book">
          {tabs.map((c) => (
            <button key={c.value} type="button" onClick={() => set({ type: c.value })} aria-pressed={f.type === c.value}
              className={`px-4 sm:px-5 min-h-12 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${f.type === c.value ? "border-[#C9A84C] text-[#0A0A0A]" : "border-transparent text-gray-600 hover:text-[#0A0A0A]"}`}>{c.label}</button>
          ))}
        </div></div>
      </div>
      <div className="container mx-auto px-4 sm:px-6 py-8">
        <div className="flex flex-wrap items-center gap-x-4 min-h-11 mb-4">
          <p role="status" className="font-semibold" data-testid="result-count">{checking ? "Checking the calendars." : `${hits.length} ${hits.length === 1 ? "place" : "places"}`}{dated && !checking ? ". Places taken on your dates are left out." : ""}</p>
          {active > 0 && <button type="button" onClick={clear} className="min-h-11 underline text-sm">Clear filters</button>}
          {taken.error && dated && taken.key === key && <p role="alert" className="text-sm text-red-700">{taken.error}</p>}
        </div>
        {hits.length === 0 && !checking ? (
          <div data-testid="no-match">
            <p className="text-xl font-semibold text-[#0A0A0A] mb-2">No place fits all of that yet.</p>
            <p className="text-gray-600 mb-6">Change a filter, or <Link href="/contact" className="underline">send us your dates</Link> and we look for a place for you.</p>
            {near.length > 0 && <><h2 className="text-lg font-bold mb-4">The closest matches</h2><div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">{near.map((l) => <PlaceCard key={l.slug} l={l} query={query} level="h3" />)}</div></>}
          </div>
        ) : <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">{hits.slice(0, more * PAGE).map((l) => <PlaceCard key={l.slug} l={l} query={query} />)}</div>}
        {hits.length > more * PAGE && <p className="text-center mt-8"><button type="button" onClick={() => setMore(more + 1)} className="min-h-12 px-8 border border-[#0A0A0A] font-medium">Show {Math.min(PAGE, hits.length - more * PAGE)} more</button></p>}
      </div>
    </>
  )
}
