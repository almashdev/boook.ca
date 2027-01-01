"use client"

import { createContext, useContext, useState } from "react"
import { RangeCalendar } from "@/features/site/RangeCalendar"
import { dayRange } from "@/lib/dates"
import type { PublicKind } from "./words"
import { nightsOverlap } from "@/lib/money"
import { addNights } from "@/lib/quote-nudge"

// The dates a visitor picks on a business's page (REQ-122). Each item has its own calendar and the request form is one: they
// share the chosen item and days here, so a press in any calendar fills the form.
export interface AskItem { id: string; title: string; kind: PublicKind; stay: boolean; price: string; taken: Array<[string, string]>; /** its owner keeps the calendar here */ known: boolean; note: string }
interface Ask { items: AskItem[]; one: AskItem; from: string; to: string; today: string; /** the chosen days are taken */ clash: boolean; pick: (item: string) => void; setDates: (from: string, to: string, item?: string) => void }
const Context = createContext<Ask | null>(null)
export function useAsk(): Ask { const a = useContext(Context); if (!a) throw new Error("useAsk outside AskProvider"); return a }

/** `start`: the days and the item of a pick by kind, already chosen. */
export function AskProvider({ items, today, start, children }: { items: AskItem[]; today: string; start?: { item: string; from: string; to: string }; children: React.ReactNode }) {
  const [s, set] = useState({ item: start?.item || items[0]!.id, from: start?.from ?? "", to: start?.to ?? "" })
  const one = items.find((i) => i.id === s.item) ?? items[0]!
  // a day rental includes its last day; a stay ends on the morning of check-out
  const end = one.stay ? s.to : s.from && addNights(s.to || s.from, 1)
  const clash = !!s.from && !!end && one.taken.some(([a, b]) => nightsOverlap(s.from, end, a, b))
  return <Context.Provider value={{ items, one, from: s.from, to: s.to, today, clash, pick: (item) => set({ ...s, item }), setDates: (from, to, item = s.item) => set({ item, from, to }) }}>{children}</Context.Provider>
}

/** The month calendar of one item, with what it can and cannot tell under it. */
export function ItemCalendar({ id }: { id: string }) {
  const a = useAsk(), i = a.items.find((x) => x.id === id)!, on = a.one.id === id
  return (<div>
    <RangeCalendar from={on ? a.from : ""} to={on ? a.to : ""} taken={i.taken} today={a.today} days={!i.stay} known={i.known} label={`Calendar of ${i.title}`} onChange={(from, to) => a.setDates(from, to, id)} />
    <p className="text-sm text-gray-700 mt-2">{i.note}</p>
  </div>)
}
/** The days chosen so far, in words. */
export function ChosenDays() {
  const { one, from, to } = useAsk()
  return <p className="text-sm" role="status" data-testid="chosen">{from && to ? <strong>{dayRange(from, to)}</strong> : from ? <><strong>{dayRange(from, from)}</strong>{one.stay ? ". Now press your check-out day." : ". For more days, press the last one."}</> : one.stay ? "Press your check-in day." : "Press the day you want."}</p>
}
/** Under an item of several: fills the form with this one and goes there. */
export function AskFor({ id }: { id: string }) {
  const a = useAsk()
  return <a href="#request" onClick={() => a.pick(id)} className="inline-flex items-center min-h-11 px-5 bg-[#C9A84C] text-[#0A0A0A] font-bold text-sm">Request this one</a>
}
