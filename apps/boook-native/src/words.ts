// Dates and tax names as a person reads them. The server sends calendar days as "2027-01-03" inside sentences; screens show
// "Jan 3, 2027". One place, so no screen can forget (src/ui.tsx passes its words through here).
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const nice = (s: string): string => s
  .replace(/(?<![\w/=-])(\d{4})-(\d\d)-(\d\d)(?![\w-])/g, (all, y: string, m: string, d: string) => (MON[+m - 1] && +d >= 1 && +d <= 31 ? `${MON[+m - 1]} ${+d}, ${y}` : all))
  .replace(/(?<![\w/=.-])(20\d\d)-(\d\d)(?![\w-])/g, (all, y: string, m: string) => (MON[+m - 1] ? `${MON[+m - 1]} ${y}` : all))
  // tax lines saved as "HST 13.0#%" by an old number format
  .replace(/(\d+)\.0#%/g, '$1%').replace(/(\d+\.\d+)#%/g, '$1%')
  // a sentence that ends in "4:15 p.m." has its full stop already
  .replace(/\b([ap]\.m)\.\.(?!\.)/g, '$1.')
  // a saved note that already ends in a full stop, and a count of one
  .replace(/(\w)\.\.(?=\s|$)/g, '$1.').replace(/(?<![\d.,])1 (guest|night|bedroom|stay|block|photo)s\b/g, '1 $1');
/** "16:00" as "4:00 p.m."; anything else is left alone. */
/** When a stay starts and ends, the site's words, to stand after the dates: " Check-in from 4:00 p.m., check-out by 11:00 a.m." */
export const stayTimes = (from?: string | null, until?: string | null): string => (from && until ? ` Check-in from ${clock(from)}, check-out by ${clock(until)}` : '');
export const clock = (s: string): string => { const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(s.trim()); return m ? `${+m[1]! % 12 || 12}:${m[2]} ${+m[1]! < 12 ? 'a.m.' : 'p.m.'}` : s; };
/** The parts of a staff page a person reads get `nice`; values, addresses, ids and what a button sends stay as they are. */
const KEEP = new Set(['go', 'p', 'do', 'path', 'key', 'ids', 'days', 'cells', 'value', 'name', 'kind', 'tone', 't', 'base', 'back']);
export function niceDoc<T>(x: T, badge = false): T {
  if (typeof x === 'string') return nice(x) as T;
  if (Array.isArray(x)) return x.map((y) => niceDoc(y, badge)) as T;
  if (!x || typeof x !== 'object') return x;
  // a file keeps its own dates (a spreadsheet reads 2027-01-03), and the map's data is read by the map, not by a person
  if (['file', 'livemap'].includes((x as { t?: string }).t ?? '')) return x;
  // "t" is a block's kind, except in a badge, where it is the words
  return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, KEEP.has(k) && !(k === 't' && badge) ? v : niceDoc(v, k === 'badges')])) as T;
}
