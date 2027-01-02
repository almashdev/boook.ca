// The screen document the staff handlers send and the app draws (apps/boook-native/src/screens/Staff). Pure data and
// pure helpers: no server or database import, so node --test runs it and the app imports its types.
import { clock12 } from '../../../lib/dates.ts';
import { datesInWords } from '../../../lib/clock.ts';

export type Tone = 'plain' | 'gold' | 'dark' | 'warn';
export type Opt = { value: string; label: string };
export type Val = string | number | boolean | string[];
export type FieldKind = 'text' | 'long' | 'number' | 'date' | 'datetime' | 'email' | 'phone' | 'url' | 'select' | 'switch' | 'checks' | 'range';
export type Field = { name: string; label: string; kind: FieldKind; options?: Opt[]; value?: Val; required?: boolean; min?: number; max?: number; hint?: string;
  /** A month calendar that fills this field with the first day and `to` with the last. `days`: the last day is part of it, and one day is enough. `taken` by the value of the field `by` (or ''), `notes` the same way. */
  to?: string; /** the last day it starts with */ until?: string; days?: boolean; by?: string; taken?: Record<string, Array<[string, string]>>; notes?: Record<string, string> };
/** A button. `do` names a write in actions.ts; `p` is what it sends; `fields` open a sheet to fill first; `confirm` asks first. */
export type Act = { do: string; label: string; p?: Record<string, Val>; fields?: Field[]; confirm?: string; tone?: 'primary' | 'quiet'; money?: boolean };
export type Badge = { t: string; tone?: Tone };
export type Item = { key: string; title: string; sub?: string; meta?: string; badges?: Badge[]; go?: string; acts?: Act[]; /** a public photo, a whole address */ image?: string };
export type Block =
  | { t: 'card'; title?: string; warn?: boolean; body: Block[] }
  | { t: 'text'; text: string; quiet?: boolean }
  | { t: 'kv'; rows: Array<[string, string]> }
  | { t: 'stats'; items: Array<{ k: string; v: string; go?: string }> }
  | { t: 'list'; empty: string; items: Item[] }
  | { t: 'chips'; items: Array<{ label: string; go: string; on?: boolean }> }
  /** `steps`: the form is asked in two short steps, the second from the field `from` on. An app build from before shows it as one. */
  | { t: 'form'; title?: string; fields: Field[]; act: Act; /** shows what `act` would send, and sends nothing; an app build from before leaves it out */ look?: Act; steps?: { from: string; titles: [string, string] } }
  | { t: 'acts'; items: Act[] }
  | { t: 'files'; ids: string[]; alt: string; base: 'files' | 'photos' | 'evidence' | 'supply'; /** they are PDFs: each has a button that opens it */ pdf?: boolean }
  | { t: 'chat'; items: Array<{ key: string; mine: boolean; who: string; body: string; at: string }> }
  | { t: 'nights'; days: string[]; rows: Array<{ key: string; title: string; cells: Array<'' | 'stay' | 'confirmed' | 'block' | 'clash'>; note?: string }> }
  | { t: 'link'; label: string; go: string }
  /** The website's Live map, drawn natively; `data` is the answer of kit live-map/server. */
  | { t: 'livemap'; data: unknown; /** the route of the app's API the map asks by itself */ live?: { ask: string } }
  /** Public photos, one at a time, large when pressed; with none, a drawing and these words. */
  | { t: 'gallery'; urls: string[]; alt: string; /** whose photos they are, when they load from its own website, and the page they stand on */ credit?: string; go?: string; icon: 'boat' | 'car' | 'building'; empty: string }
  /** A month at a time of available and taken days, to look at. */
  | { t: 'month'; label: string; taken: Array<[string, string]>; note: string }
  | { t: 'steps'; items: Array<[string, string]> }
  | { t: 'share'; label: string; title: string; url: string }
  /** A file the phone makes from `text` and hands to its share sheet (a report as CSV for the accountant). */
  | { t: 'file'; label: string; name: string; text: string };
export type PullAct = { id: string; label: string; go?: string; act?: Act };
export type Doc = { path: string; title: string; lead?: string; badges?: Badge[]; blocks: Block[]; pull?: PullAct[]; search?: boolean; refresh_s?: number;
  /** A bar at the foot of the phone that goes to the form with this button (`form`), until the form is on screen. */ ask?: { title: string; sub: string; label: string; form: string } };

export type Role = 'admin' | 'sales' | 'guest_support' | 'operations' | 'finance' | 'crew';
export const ROLES: readonly Role[] = ['admin', 'sales', 'guest_support', 'operations', 'finance', 'crew'];
export const isRole = (v: unknown): v is Role => typeof v === 'string' && (ROLES as readonly string[]).includes(v);

// ---- helpers the page builders share
export const words = (s: string | null | undefined) => (s ?? '').replace(/_/g, ' ').replace(/\betransfer\b/, 'e-transfer');
export const wordsCap = (s: string | null | undefined) => { const w = words(s); return w.charAt(0).toUpperCase() + w.slice(1); };
export const dollars = (cents: number | null | undefined, exact = true): string => { const c = cents ?? 0; const d = exact || c % 100 !== 0 ? 2 : 0; return `$${(c / 100).toLocaleString('en-CA', { maximumFractionDigits: d, minimumFractionDigits: d })}`; };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Dec 7, 2:05 p.m." in Toronto time, the same words as the site (dayClock). */
export function when(iso: string | null | undefined): string {
  if (!iso) return '';
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(t).map((x) => [x.type, x.value]));
  return `${MON[Number(p.month) - 1]} ${Number(p.day)}, ${clock12(`${p.hour}:${p.minute}`)}`;
}
export const statusTone = (s: string): Tone => (['confirmed', 'won', 'completed', 'done', 'checked_in'].includes(s) ? 'dark' : ['requested', 'new', 'offered', 'needs_info', 'quoted'].includes(s) ? 'gold' : ['declined', 'cancelled', 'lost', 'spam', 'failed'].includes(s) ? 'warn' : 'plain');
/** A status word starts with a capital, as on the site (first-letter:uppercase). */
export const badge = (t: string, tone: Tone = 'plain'): Badge => ({ t: t.charAt(0).toUpperCase() + t.slice(1), tone });
export const card = (title: string | undefined, ...body: Array<Block | null | false | undefined>): Block => ({ t: 'card', ...(title ? { title } : {}), body: body.filter(Boolean) as Block[] });
export const warnCard = (title: string | undefined, ...body: Array<Block | null | false | undefined>): Block => ({ ...(card(title, ...body) as Extract<Block, { t: 'card' }>), warn: true });
export const text = (s: string, quiet = false): Block => ({ t: 'text', text: s, ...(quiet ? { quiet } : {}) });
/** A value that is only small letters ("property owner", "none") is a word of ours, so it starts with a capital; an address, a code or what a person typed stays as it is. */
const shown = (k: string, v: string): string => (k !== 'Message' && /^[a-z][a-z ]*$/.test(v) ? v[0]!.toUpperCase() + v.slice(1) : v);
export const kv = (rows: Array<[string, string | number | null | undefined]>): Block => ({ t: 'kv', rows: rows.filter(([, v]) => v !== null && v !== undefined && String(v) !== '').map(([k, v]) => [k, shown(k, String(v))] as [string, string]) });
export const list = (empty: string, items: Item[]): Block => ({ t: 'list', empty, items });
export const form = (fields: Field[], act: Act, title?: string, look?: Act): Block => ({ t: 'form', ...(title ? { title } : {}), fields, act, ...(look ? { look } : {}) });
export const acts = (...items: Array<Act | null | false | undefined>): Block => ({ t: 'acts', items: items.filter(Boolean) as Act[] });
export const f = (name: string, label: string, kind: FieldKind = 'text', o: Partial<Field> = {}): Field => ({ name, label, kind, ...o });
export const opts = (...pairs: Array<string | readonly [string, string]>): Opt[] => pairs.map((x) => (typeof x === 'string' ? { value: x, label: words(x).charAt(0).toUpperCase() + words(x).slice(1) } : { value: x[0], label: x[1] }));
export const ok = (path: string) => `/staff/${path}`.replace(/\/+$/, '');
/** A block with every date its people read in words ("Jan 3 to 6, 2027"). Field values, ids and links keep the stored form. */
export function inWords(b: Block): Block {
  const w = datesInWords;
  switch (b.t) {
    case 'card': return { ...b, ...(b.title ? { title: w(b.title) } : {}), body: b.body.map(inWords) };
    case 'text': return { ...b, text: w(b.text) };
    case 'kv': return { ...b, rows: b.rows.map(([k, v]) => [w(k), w(v)] as [string, string]) };
    case 'stats': return { ...b, items: b.items.map((x) => ({ ...x, v: w(x.v) })) };
    case 'list': return { ...b, items: b.items.map((x) => ({ ...x, title: w(x.title), ...(x.sub ? { sub: w(x.sub) } : {}), ...(x.meta ? { meta: w(x.meta) } : {}), ...(x.badges ? { badges: x.badges.map((y) => ({ ...y, t: w(y.t) })) } : {}) })) };
    case 'nights': return { ...b, rows: b.rows.map((r) => ({ ...r, title: w(r.title) })) };
    default: return b;
  }
}
