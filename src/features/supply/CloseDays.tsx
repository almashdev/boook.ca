"use client"

import { DateField } from '@almash/kit/ui/date-field'
import { useState } from "react"
import { RangeCalendar } from "@/features/site/RangeCalendar"

/** The owner's calendar: press the first and the last day, then the button of the form closes them. The dates can be typed too. */
export function CloseDays({ taken, today, field }: { taken: Array<[string, string]>; today: string; field: string }) {
  const [d, setD] = useState({ from: "", to: "" })
  return (<>
    <div className="max-w-md mb-4"><RangeCalendar from={d.from} to={d.to} taken={taken} today={today} days label="Your calendar" onChange={(from, to) => setD({ from, to })} /></div>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm font-medium">First day<DateField name="from" required min={today} value={d.from} onChange={(e) => setD({ ...d, from: e.target.value })} className={field} /></label>
      <label className="text-sm font-medium">Last day<DateField name="to" min={d.from || today} value={d.to} onChange={(e) => setD({ ...d, to: e.target.value })} className={field} /></label>
    </div></>)
}
