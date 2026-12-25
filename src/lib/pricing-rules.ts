// The kinds of pricing rule (0147) and the fields each one has: one list for the Admin page and the app's screen. Pure.
export type RuleKind = 'season' | 'weekend' | 'length' | 'last_minute' | 'far_ahead' | 'gap' | 'limits';
export type RuleField = { name: string; label: string; kind: 'date' | 'number' | 'switch'; required?: boolean; min?: number; max?: number; step?: number };
export interface Rule { id: string; listing_id: string | null; listing: string | null; kind: RuleKind; name: string; active: boolean; words: string; start_date: string | null; end_date: string | null; yearly: boolean; pct: number | null; price_cents: number | null;
  min_nights: number | null; nights_from: number | null; days: number | null; gap_nights: number | null; floor_cents: number | null; ceiling_cents: number | null }
const pct = (label: string, required = true): RuleField => ({ name: 'pct', label, kind: 'number', required, min: -90, max: 300, step: 0.1 });
const money = (name: string, label: string): RuleField => ({ name, label, kind: 'number', min: 0, max: 50000, step: 0.01 });
const whole = (name: string, label: string, min: number, max: number, required = true): RuleField => ({ name, label, kind: 'number', required, min, max, step: 1 });
export const KINDS: Record<RuleKind, { label: string; hint: string; name: string; fields: RuleField[] }> = {
  season: { label: 'Season or named dates', hint: 'A percent change, a nightly price or a minimum stay between two nights.', name: 'Summer', fields: [{ name: 'start_date', label: 'First night', kind: 'date', required: true }, { name: 'end_date', label: 'Last night', kind: 'date', required: true },
    { name: 'yearly', label: 'Every year', kind: 'switch' }, pct('Change in %', false), money('price', 'Or a nightly price $'), whole('min_nights', 'Minimum nights', 1, 365, false)] },
  weekend: { label: 'Weekend nights', hint: 'Friday and Saturday nights. A place with its own weekend price keeps it.', name: 'Weekend', fields: [pct('Change in %')] },
  length: { label: 'Longer stay', hint: 'A discount for stays of this many nights or more.', name: 'Weekly stay', fields: [whole('nights_from', 'From how many nights', 2, 365), { ...pct('Discount in %'), min: -90, max: 90 }] },
  last_minute: { label: 'Last minute', hint: 'A change when check-in is close.', name: 'Last minute', fields: [whole('days', 'Check-in within how many days', 0, 730), pct('Change in % (a discount with a minus)')] },
  far_ahead: { label: 'Far ahead', hint: 'A change when check-in is a long way off.', name: 'Early booking', fields: [whole('days', 'Check-in at least how many days away', 0, 730), pct('Change in % (a discount with a minus)')] },
  gap: { label: 'Short gap between stays', hint: 'A stay may fill a gap this short whatever the minimum, with a price change if you want one.', name: 'Short stay', fields: [whole('gap_nights', 'Gap of up to how many nights', 1, 14), pct('Change in % (a discount with a minus)', false)] },
  limits: { label: 'Lowest and highest price', hint: 'No rule takes a night outside these.', name: 'Price limits', fields: [money('floor', 'Lowest price a night $'), money('ceiling', 'Highest price a night $')] }
};
export const RULE_FIELDS = [...new Set(Object.values(KINDS).flatMap((k) => k.fields.filter((x) => x.kind !== 'switch').map((x) => x.name)))];
const dollars = (c: number | null) => (c === null ? '' : String(c / 100));
/** What a rule holds, as the form shows it. */
export const ruleValue = (r: Rule, field: string): string => (field === 'price' ? dollars(r.price_cents) : field === 'floor' ? dollars(r.floor_cents) : field === 'ceiling' ? dollars(r.ceiling_cents) : String((r as unknown as Record<string, unknown>)[field] ?? ''));

export interface Day { night: string; state: 'free' | 'stay' | 'block'; weekend: boolean; base_cents: number; cents: number; min_nights: number; steps: Array<{ what: string; label: string; pct?: number | null; from?: number; to?: number; by?: number }> }
export interface Suggestion { key: string; title: string; why: string; will: string }
export interface Pricing { on: boolean; may_edit: boolean; listings: Array<{ id: string; title: string; status: string; rules: number }>; rules: Rule[]; days: Day[]; suggestions: Suggestion[];
  listing: { id: string; title: string; price_cents: number; weekend_price_cents: number | null; weekly_discount_pct: number; monthly_discount_pct: number; min_nights: number; owner_min_cents: number | null; owner_max_cents: number | null; by_night: boolean } | null }
const $ = (c: number) => `${c < 0 ? '-' : ''}$${(Math.abs(c) / 100).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** Why a night costs what it does: the listing's price, then each step in the order it is worked out. */
export function whyNight(d: Day): string {
  const steps = d.steps.map((s) => (s.by !== undefined ? `${s.label} ${s.by > 0 ? '+' : ''}${$(s.by)}` : `${s.label} ${$(s.from ?? 0)} to ${$(s.to ?? 0)}`));
  return [`Listing price ${$(d.base_cents)}`, ...steps].join(', then ');
}
