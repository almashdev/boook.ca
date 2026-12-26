// What Boook's two request forms give the kit's request steps (REQ-140): the button looks, and the days as a field
// the steps can ask for, since a calendar is not one.
export const STEP_BUTTONS = { nextClass: "py-3 px-6 bg-[#0A0A0A] text-white font-medium min-h-11", backClass: "py-3 px-5 border border-gray-300 bg-white font-medium min-h-11" }

export function NeedDays({ ok, label }: { ok: boolean; label: string }) {
  return <input className="sr-only" tabIndex={-1} required aria-label={label} value={ok ? "yes" : ""} onChange={() => undefined} />
}
