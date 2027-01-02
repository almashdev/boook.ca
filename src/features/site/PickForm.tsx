"use client"

import { DateField } from '@almash/kit/ui/date-field'
import { useState } from "react"
import { PLACES, type PickAsk } from "@/lib/pick"

/** Where, when and how many for a kind (platform REQ-148). A plain GET form: the answer is the page of the listing we picked. */
export function PickForm({ kind, start, today }: { kind: { code: string; /** nights, so a day to leave is needed */ stay: boolean }; start: PickAsk; today: string }) {
  const [from, setFrom] = useState(start.from), [to, setTo] = useState(start.to)
  const field = "w-full min-w-0 border border-gray-300 px-2 py-3 text-base bg-white mt-1 min-h-11", label = "text-sm font-medium text-[#0A0A0A] min-w-0"
  const missing = [!from && (kind.stay ? "a check-in day" : "a day"), kind.stay && !(to > from) && "a check-out day after it"].filter(Boolean) as string[]
  return (
    <form action="/pick" data-testid="pick-form" className="grid gap-4 p-5 bg-[#F5F3F0] border border-gray-200" onSubmit={(e) => { if (missing.length) e.preventDefault() }}>
      <input type="hidden" name="kind" value={kind.code} />
      <label className={label}>Where<select name="where" defaultValue={start.where} className={field}>{PLACES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-3">
        <label className={label}>{kind.stay ? "Check-in" : "First day"}<DateField name="from" required min={today} value={from} onChange={(e) => setFrom(e.target.value)} className={field} /></label>
        <label className={label}>{kind.stay ? "Check-out" : "Last day (optional)"}<DateField name="to" required={kind.stay} min={from || today} value={to} onChange={(e) => setTo(e.target.value)} className={field} /></label>
      </div>
      <label className={label}>People<input name="guests" type="number" inputMode="numeric" min={1} max={99} defaultValue={start.guests} className={field} /></label>
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={missing.length > 0} title={missing.length > 0 ? "Fill in what is listed as missing first." : undefined} className="py-3 px-6 bg-[#C9A84C] text-[#0A0A0A] font-bold min-h-11 max-sm:w-full disabled:opacity-50">Show me the pick</button>
        {missing.length > 0 && <p className="text-sm text-gray-700">Still needed: {missing.join(", ")}.</p>}
      </div>
    </form>
  )
}
