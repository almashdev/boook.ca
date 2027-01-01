import { auditQuiet, auditWho, auditWords } from '@almash/kit/audit';
import type { Control } from '../../../../../src/lib/settings-form.ts';
// Pure screen logic for the Admin portal (no React Native import, so it runs under node --test): the site's own words
// for dates and money, list search and filters, the forms' bodies, and each page's one-line summaries.
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Nov 8, 2026, 3:05 p.m." in Toronto time, the site's dayClock; '' when there is no time. */
export function when(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: false }).formatToParts(d).map((x) => [x.type, x.value]));
  const h = Number(p.hour) % 24, m = p.minute;
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${MON[Number(p.month) - 1]} ${Number(p.day)}, ${p.year}, ${hh}:${m} ${h < 12 ? 'a.m.' : 'p.m.'}`;
}
export const words = (s: string | null | undefined) => (s ?? '').replace(/_/g, ' ');
export const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
/** The site's dollars(): whole dollars show without cents unless `exact`. */
export const dollars = (cents: number, exact = false): string => { const d = exact || cents % 100 !== 0 ? 2 : 0; return `$${(cents / 100).toLocaleString('en-CA', { maximumFractionDigits: d, minimumFractionDigits: d })}`; };
export const money2 = (c: number) => `$${(c / 100).toFixed(2)}`;

/** Case-folded contains over several fields: an empty query keeps every row. */
export function matches(q: string, ...fields: Array<string | number | null | undefined>): boolean {
  const n = q.trim().toLowerCase();
  return !n || fields.some((f) => String(f ?? '').toLowerCase().includes(n));
}

// ---- Listings
export type ListingFilter = 'all' | 'live' | 'draft' | 'hidden' | 'sample' | 'real';
export const LISTING_FILTERS: Array<{ id: ListingFilter; label: string }> = [{ id: 'all', label: 'All' }, { id: 'live', label: 'Live' }, { id: 'draft', label: 'Draft' }, { id: 'hidden', label: 'Hidden' }, { id: 'real', label: 'Real' }, { id: 'sample', label: 'Sample' }];
export function filterListings<T extends { title: string; category: string; city: string | null; status: string; is_sample: boolean }>(rows: T[], q: string, f: ListingFilter): T[] {
  return rows.filter((r) => matches(q, r.title, r.category, r.city, r.status) && (f === 'all' || (f === 'sample' ? r.is_sample : f === 'real' ? !r.is_sample : r.status === f)));
}
export const listingLead = (rows: Array<{ is_sample: boolean }>) => { const real = rows.filter((r) => !r.is_sample).length; return `${real} real, ${rows.length - real} sample. Sample items are labelled on the site, stay out of the sitemap and place pages, and never take a stay.`; };

const TEXT_FIELDS = ['title', 'category', 'property_type', 'status', 'description', 'search_copy', 'location_label', 'market', 'city_id', 'area_id', 'exact_address', 'price_unit', 'max_guests', 'bedrooms', 'beds', 'baths', 'check_in_time', 'check_out_time', 'amenities', 'house_rules', 'weekly_discount_pct', 'monthly_discount_pct', 'min_nights', 'access_code', 'access_notes'] as const;
const money = (c: unknown) => (c === null || c === undefined || c === '' ? '' : String(Number(c) / 100));
/** The form's starting values from a listing row, as the site's edit page fills them. */
export function listingForm(l: Record<string, unknown> | null): Record<string, string | boolean> {
  const v = (k: string) => (l && l[k] !== null && l[k] !== undefined ? String(l[k]) : '');
  const f: Record<string, string | boolean> = {};
  for (const k of TEXT_FIELDS) f[k] = v(k);
  if (!l) { f.category = 'property'; f.status = 'draft'; f.market = 'Toronto'; f.price_unit = 'night'; }
  f.images = Array.isArray(l?.images) ? (l!.images as string[]).join('\n') : '';
  f.amenities = Array.isArray(l?.amenities) ? (l!.amenities as string[]).join(', ') : '';
  f.price = l ? money(l.price_cents) : '';
  f.monthly_price = l?.monthly_price_cents ? money(l.monthly_price_cents) : '';
  f.weekend_price = l?.weekend_price_cents != null ? money(l.weekend_price_cents) : '';
  f.cleaning_fee = l?.cleaning_fee_cents ? money(l.cleaning_fee_cents) : '';
  f.deposit = l?.deposit_cents != null ? money(l.deposit_cents) : '';
  f.available = l ? l.available === true : true; f.featured = l?.featured === true; f.is_sample = l?.is_sample === true; f.instant_book = l?.instant_book === true;
  return f;
}
/** The body of POST /admin/listings/save: the same fields the site's form posts; the id is '' for a new listing. */
export function listingBody(id: string, f: Record<string, string | boolean>): Record<string, unknown> { return { ...f, id: id === 'new' ? '' : id }; }
export const feedUrlOk = (u: string) => /^https:\/\/\S+$/.test(u.trim());

// ---- Settings
/** What the form sends before anything is changed: one value a control. */
export const settingStart = (cs: Control[]): Record<string, Control['value']> => Object.fromEntries(cs.map((c) => [c.name, c.value]));
/** The heading above a control: its part's name, once, where the part starts. */
export const settingPart = (cs: Control[], i: number): string | null => { const c = cs[i]!, p = cs[i - 1]; return c.group && (p?.group !== c.group || p?.row !== c.row) ? c.group : null; };
export const settingTick = (v: string[], x: string): string[] => (v.includes(x) ? v.filter((y) => y !== x) : [...v, x]);
export const EMAIL_WORD = { now: 'At once', digest: 'Daily email', off: 'Off' } as const;
export const emailRuleName = (r: { template: string; label: string | null }) => { const s = r.label ?? r.template.replace(/^staff_/, '').replace(/_/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1); };

// ---- Logs and email
export const logged = (l: { action: string; subject: string | null }): boolean => !auditQuiet(l.action, l.subject);
export function auditLine(l: { action: string; subject: string | null; target: string | null; via: string | null; actor: string; at: string }) {
  const w = auditWords(l.action, l.subject, { hub_line_set: 'Shared phone line set' });
  return { title: `${auditWho(l.actor)}: ${w.what}`, detail: [w.on, l.target ? l.target.slice(0, 8) : '', l.via ?? '', when(l.at)].filter(Boolean).join(', ') };
}

// ---- Health
export function healthFacts(h: { schema: number; outbox: { queued: number; stale: number; failed_today: number; sent_today: number }; cache: { rows: number; hits: number }; gazetteer: number; line_set: boolean; local_admin: { enabled: boolean; last_used_at: string | null } }, c: { memory: number; database: number; built: number; lastGood: number }): Array<[string, string, boolean]> {
  return [
    ['Database schema', String(h.schema).padStart(4, '0'), true],
    ['Email waiting', `${h.outbox.queued} (${h.outbox.stale} for more than 30 minutes)`, h.outbox.stale === 0],
    ['Email today', `${h.outbox.sent_today} sent, ${h.outbox.failed_today} failed`, h.outbox.failed_today === 0],
    ['Shared phone line', h.line_set ? 'Set by the hub: Call, Text and WhatsApp buttons are shown' : 'Not provided by the hub yet: the buttons are hidden', h.line_set],
    ['Page cache', `${h.cache.rows} pages kept, ${h.cache.hits} reads served from it; this server: ${c.memory} from memory, ${c.database} from the database, ${c.built} built, ${c.lastGood} last good copies`, true],
    ['Places gazetteer', `${h.gazetteer} places loaded`, h.gazetteer > 0],
    ['Break-glass admin', h.local_admin.enabled ? `Set up${h.local_admin.last_used_at ? `, last used ${when(h.local_admin.last_used_at)}` : ', never used'}` : 'Not set up (scripts/break-glass.mjs on the server)', h.local_admin.enabled]
  ];
}
export const stuckLead = (s: { on?: boolean; idle_minutes?: number; errors?: number } | null) => `The guide is offered after ${s?.idle_minutes ?? 3} minutes busy on a page with nothing saved, ${s?.errors ?? 3} form errors, or going back and forth${s?.on === false ? '. It is switched off in Settings (stuck_help)' : ''}. A page high on this list needs clearer words or a better guide section.`;

// ---- KPIs
export type Kpi = { key: string; label: string; value: number | null; target: number | null; unit: 'count' | 'pct' | 'nights' | 'min'; met: boolean | null };
export const kpiShow = (v: number | null, unit: Kpi['unit']) => (v === null ? 'No cases yet' : unit === 'pct' ? `${v}%` : unit === 'min' ? `${v} min` : unit === 'nights' ? `${v} nights` : String(v));
export const kpiTarget = (k: Kpi) => (k.target === null ? 'For the record' : `Target ${kpiShow(k.target, k.unit)}`);
export function weekBefore(week: string): string { const d = new Date(`${week}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - 7); return d.toISOString().slice(0, 10); }

// ---- Money
export const payoutLine = (w: { owner: string | null; amount_cents: number; reference: string }) => `${w.owner ?? 'Payee'}: ${money2(w.amount_cents)} for ${w.reference}`;
export const bankLine = (b: { owner: string | null; holder: string; institution_no: string; transit_no: string; last4: string }) => `${b.owner ?? 'Owner'}: ${b.holder}, institution ${b.institution_no}, transit ${b.transit_no}, account ending ${b.last4}`;
export const sendingLine = (on: boolean) => (on ? 'On: approved payouts are sent through Airwallex.' : 'Off: nothing is sent through Airwallex.');
export const taxTitle = (r: { label: string; city_id: string | null }, cities: Array<{ id: string; name: string }>) => `${r.label}: ${r.city_id ? cities.find((c) => c.id === r.city_id)?.name ?? r.city_id : 'Every city'}`;
export const taxBody = (r: { label: string; rate: string; base: string; max_nights: string; active: boolean }, id: string, city_id = '', code = ''): Record<string, unknown> => ({ id, city_id, code, label: r.label, rate: r.rate, base: r.base, max_nights: r.max_nights, active: r.active });
export const taxCodeOk = (c: string) => /^[a-z][a-z0-9_]{1,29}$/.test(c);
export const payTermLine = (p: { name: string; role: string; salary_cents: number | null; hourly_cents: number | null; commission_bps: number | null; note: string | null }) =>
  `${p.name}, ${words(p.role)}: ${p.salary_cents ? `${dollars(p.salary_cents, true)} a month` : ''}${p.hourly_cents ? `${dollars(p.hourly_cents, true)} an hour` : ''}${!p.salary_cents && !p.hourly_cents ? 'no pay terms yet' : ''}${p.commission_bps !== null ? `, ${p.commission_bps / 100}% commission` : ''}${p.note ? ` (${p.note})` : ''}`;
export const payLead = (t: { currency: string; rules: { sales_low_bps: number; sales_mid_bps: number; sales_high_bps: number; mid_nights: number; high_nights: number } }) =>
  `Salaries are paid every pay period by the days in it; hourly people by the hours Finance enters on the pay run. Pay is in ${t.currency} unless a person has their own currency. Sales earn ${t.rules.sales_low_bps / 100}% of a stay's nights, ${t.rules.sales_mid_bps / 100}% from ${t.rules.mid_nights} nights in the month and ${t.rules.sales_high_bps / 100}% from ${t.rules.high_nights} (Settings, commission_rules). A rate here replaces the tiers for that person.`;

// ---- SEO
export const pct1 = (n: number | null) => (n === null ? '' : `${(n * 100).toFixed(1)}%`);
export const pos1 = (n: number | null) => (n === null ? '' : Number(n).toFixed(1));
export const BUCKET: Record<string, string> = { indexed: 'Indexed', crawled: 'Crawled, not indexed', discovered: 'Found, not crawled', unknown: 'Unknown to Google', other: 'Other' };
export const coverageLine = (c: Record<string, number>) => `${Object.entries(c).map(([b, n]) => `${n} ${BUCKET[b] ?? b}`).join(', ')}.`;

// ---- Terms, rewards, academy, deck, investors, healing
export const AUDIENCES: Array<[string, string]> = [['all', 'Everyone'], ['guest', 'Guests'], ['owner', 'Property owners'], ['partner', 'Partners'], ['staff', 'Staff']];
export const termsOk = (b: { title: string; summary: string; url: string }) => b.title.trim().length >= 5 && b.title.length <= 120 && b.summary.trim().length >= 20 && b.summary.length <= 1000 && /^\/[a-z0-9/_-]*$/.test(b.url);
export const adjustOk = (b: { email: string; points: string; reason: string }) => /^\S+@\S+\.\S+$/.test(b.email) && /^-?\d+$/.test(b.points) && Math.abs(Number(b.points)) <= 100000 && Number(b.points) !== 0 && b.reason.trim().length >= 5 && b.reason.length <= 160;
export const sceneText = (s: { caption: string; say?: string; points?: string[] }) => [s.caption, ...(s.points ?? []).map((p) => `- ${p}`), ...(s.say ? [`Say: ${s.say}`] : [])].join('\n');
/** Scenes as the academy editor's text box shows them: one block per scene, blank line between. */
export const scenesText = (scenes: Array<{ caption: string; say?: string; points?: string[] }>) => scenes.map(sceneText).join('\n\n');
export const passPctOk = (v: string) => /^\d+$/.test(v) && Number(v) >= 50 && Number(v) <= 100;
export const optionsOk = (text: string, answer: string) => { const n = text.split('\n').map((x) => x.trim()).filter(Boolean).length; const a = Number(answer); return n >= 2 && n <= 6 && Number.isInteger(a) && a >= 1 && a <= n; };
export const slideLines = (s: { kind: string; subtitle?: string; points?: string[]; body?: string; figures?: Array<{ label: string; value: string; source: string }> }) =>
  s.kind === 'title' ? (s.subtitle ? [s.subtitle] : []) : s.kind === 'points' ? s.points ?? [] : s.kind === 'text' ? (s.body ? [s.body] : []) : s.kind === 'figures' ? (s.figures ?? []).flatMap((f) => [`${f.label}: ${f.value}`, `Source: ${f.source}`]) : [];
export const versionLine = (i: { version: number; updated_on: string }) => `Version ${i.version}, updated ${longDate(i.updated_on)}`;
export function longDate(s: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s ?? '');
  return m ? `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}` : '';
}
export const httpsOk = (u: string) => /^https:\/\/\S+$/.test(u.trim()) && u.length <= 500;
export function healSections<T extends { status: string }>(incidents: T[]) {
  return { needs: incidents.filter((i) => i.status === 'escalated'), fixing: incidents.filter((i) => i.status === 'open' || i.status === 'healing'), fixed: incidents.filter((i) => i.status === 'healed') };
}
export const healCounts = (c: { open: number; escalated: number; healed_7d: number; healed_by_playbook_7d: number; attempts_7d: number }) => `${c.escalated} need you, ${c.open} being fixed, ${c.healed_7d} fixed this week (${c.healed_by_playbook_7d} by a fix), ${c.attempts_7d} fixes run this week.`;
export const crawlerVerdict = (day: Array<{ hits: number; e5xx: number; slow: number }>): string => {
  const hits = day.reduce((n, d) => n + d.hits, 0);
  if (hits === 0) return 'No crawler visit reached the server in the last 24 hours.';
  const bad = day.reduce((n, d) => n + d.e5xx, 0), slow = day.reduce((n, d) => n + d.slow, 0);
  if (bad === 0 && slow === 0) return `${hits} crawler visits in the last 24 hours, no server error, none slow.`;
  return `${hits} crawler visits in the last 24 hours: ${bad} server error${bad === 1 ? '' : 's'}, ${slow} slow answer${slow === 1 ? '' : 's'} (5 seconds or more).`;
};
/** A tablet shows blocks side by side; a heading (its key starts with "h-") keeps a row to itself, so what follows starts under it. */
export function rowsOf<B extends { key: string }>(blocks: B[], columns: number): B[][] {
  const out: B[][] = [];
  for (const b of blocks) { const last = out.at(-1); if (last && last.length < columns && !b.key.startsWith('h-') && !last[0]!.key.startsWith('h-')) last.push(b); else out.push([b]); }
  return out;
}
