// The native app's page document (REQ-094, content slice). The server fetches the site's own server-rendered HTML for a
// public path and turns it into typed blocks here; the app draws the blocks natively. Pure code: no server or React import,
// so it runs under node --test. Only an allow-list of tags is read; scripts, styles, forms and hidden parts are dropped.

export type Run = { t: string; href?: string; b?: 1; i?: 1; code?: 1 };
export type Tone = 'dark' | 'paper';
export interface Stat { value: string; unit?: string; label: string; icon?: string; meter?: number }
export interface Bar { label: string; value: string; share: number }
export interface Board {
  title: string; icon?: string; wide?: boolean; paras: string[]; stats?: Stat[]; gauge?: { value: number; max: number; label: string };
  chart?: { caption: string; columns: boolean; bars: Bar[] }; specs?: Array<[string, string]>; chips?: Array<{ label: string; href: string }>;
  timeline?: Array<{ when?: string; title: string; sub?: string; href?: string }>; swatches?: Array<{ name: string; code?: string; colour?: string }>;
  table?: { head: string[]; rows: string[][] };
}
/** The calculator's numbers, read from the site's settings by the server (fee by number of listings and slider defaults). */
export interface CalculatorData { tiers: Array<{ label: string; pct: number }>; property: Record<string, number>; /** who keeps the cleaning fee: boook or owner */ cleaning_to?: string }
export type BlockBody =
  | { type: 'breadcrumb'; items: Array<{ label: string; href?: string }> }
  | { type: 'hero'; title: string; sub?: string; image?: string; eyebrow?: string }
  | { type: 'eyebrow'; text: string }
  | { type: 'heading'; level: 2 | 3 | 4; text: string }
  | { type: 'paragraph'; runs: Run[] }
  | { type: 'list'; ordered: boolean; items: Run[][] }
  | { type: 'image'; src: string; alt: string; ratio?: number }
  | { type: 'table'; head: string[]; rows: string[][] }
  | { type: 'faq'; items: Array<{ q: string; a: Run[] }> }
  | { type: 'link-cards'; cards: Array<{ title: string; text?: string; href: string; image?: string }> }
  | { type: 'features'; variant: 'plain' | 'card'; cols: number; /** small cards, two in a row on a phone */ tiles?: true; items: Array<{ icon?: string; title: string; text?: string; href?: string }> }
  | { type: 'steps'; items: Array<{ n: string; title: string; text?: string }> }
  | { type: 'stats'; title?: string; items: Stat[] }
  | { type: 'board'; board: Board }
  | { type: 'ticker'; items: string[] }
  | { type: 'dots' }
  | { type: 'button'; label: string; href: string; style: 'solid' | 'outline' }
  | { type: 'cta'; title: string; text?: string; label: string; href: string; style?: 'solid' | 'outline' }
  | { type: 'widget'; kind: 'calculator'; data?: CalculatorData };
export type Block = BlockBody & { tone?: Tone };
export interface PageDoc { path: string; title: string; description: string | null; blocks: Block[]; truncated: boolean; sticky?: { label: string; href: string } }

/** The fee band's label as the site writes it: "1", "2 to 3", "11+". */
export const tierLabel = (t: { from: number; to: number | null }): string => (t.to === null ? `${t.from}+` : t.to === t.from ? String(t.from) : `${t.from} to ${t.to}`);
export const MAX_HTML = 1_500_000;
export const MAX_BLOCKS = 400;
const MAX_TEXT = 4000;
const MAX_NODES = 40_000;

/** Public content sections the app may read (the first path segment). Everything else is refused. */
export const CONTENT_ROOTS = ['about', 'answers', 'faq', 'guide', 'guides', 'notes', 'privacy', 'terms', 'cancellation-policy', 'how-it-works', 'services', 'partners', 'owners', 'host', 'for', 'in', 'rentals', 'stays', 'cars', 'cars-for-rent', 'boats', 'find', 'car-models', 'chauffeur', 'compare', 'q', 'link-expired'] as const;

/** A safe own-origin path for a request ("/about"), or null. No scheme, host, dot segments, query, or hash. */
export function cleanPath(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 200) return null;
  let p = raw.split('#')[0]!.split('?')[0]!;
  if (!p.startsWith('/') || p.startsWith('//') || p.includes('\\')) return null;
  try { p = decodeURIComponent(p); } catch { return null; }
  if (!/^\/[A-Za-z0-9\-._~/]*$/.test(p) || p.split('/').some((s) => s === '..' || s === '.')) return null;
  p = p.replace(/\/{2,}/g, '/').replace(/(.)\/$/, '$1');
  if (p === '/') return p;
  const segs = p.slice(1).split('/');
  if (!(CONTENT_ROOTS as readonly string[]).includes(segs[0]!)) return null;
  if (segs[0] === 'partners' && segs[1] === 'portal') return null;
  return p;
}

// ---- a small HTML reader --------------------------------------------------------------------------------------------
interface El { tag: string; attrs: Record<string, string>; kids: Array<El | string> }
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style', 'noscript', 'template', 'textarea', 'title']);
const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '(c)', mdash: ', ', ndash: '-', hellip: '...', rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', middot: '·', times: 'x', bull: '·', euro: 'EUR ', pound: 'GBP ' };
export function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') { const n = e[1]!.toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; }
    return ENT[e.toLowerCase()] ?? m;
  });
}

function parse(html: string): El {
  const root: El = { tag: '#root', attrs: {}, kids: [] };
  const stack: El[] = [root];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>|<![^>]*>/g;
  let last = 0, nodes = 0, m: RegExpExecArray | null;
  const text = (s: string) => { if (s) stack[stack.length - 1]!.kids.push(s); };
  while ((m = re.exec(html))) {
    if (++nodes > MAX_NODES) break;
    text(html.slice(last, m.index)); last = re.lastIndex;
    if (!m[2]) continue;
    const tag = m[2].toLowerCase();
    if (m[1]) {
      for (let i = stack.length - 1; i > 0; i--) if (stack[i]!.tag === tag) { stack.length = i; break; }
      continue;
    }
    const attrs: Record<string, string> = {};
    const ar = /([^\s=/"'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
    let a: RegExpExecArray | null;
    while ((a = ar.exec(m[3] ?? ''))) attrs[a[1]!.toLowerCase()] = decode(a[2] ?? a[3] ?? a[4] ?? '');
    const el: El = { tag, attrs, kids: [] };
    stack[stack.length - 1]!.kids.push(el);
    if (VOID.has(tag) || (m[3] ?? '').trimEnd().endsWith('/')) continue;
    if (RAW.has(tag)) {
      const end = new RegExp(`</${tag}\\s*>`, 'ig'); end.lastIndex = re.lastIndex;
      const c = end.exec(html);
      const stop = c ? c.index : html.length;
      if (tag === 'title') el.kids.push(html.slice(re.lastIndex, stop));
      re.lastIndex = c ? end.lastIndex : html.length; last = re.lastIndex;
      continue;
    }
    stack.push(el);
  }
  text(html.slice(last));
  return root;
}

const SKIP = new Set(['script', 'style', 'noscript', 'template', 'svg', 'form', 'input', 'button', 'select', 'textarea', 'iframe', 'canvas', 'video', 'audio', 'object', 'embed', 'head', 'dialog', 'header', 'footer', 'picture-skip', 'map', 'link', 'meta', 'title']);
const BLOCKISH = new Set(['p', 'div', 'section', 'article', 'main', 'ul', 'ol', 'li', 'table', 'details', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'figure', 'img', 'nav', 'aside', 'hr', 'dl', 'dt', 'dd', 'picture', 'address', 'fieldset']);
const hidden = (e: El) => e.attrs.hidden !== undefined || e.attrs['aria-hidden'] === 'true' || /(^|\s)(hidden|sr-only)(\s|$)/.test(e.attrs.class ?? '');
const find = (e: El, tag: string): El | null => { for (const k of e.kids) if (typeof k !== 'string') { if (k.tag === tag) return k; const r = find(k, tag); if (r) return r; } return null; };
const hasBlock = (e: El): boolean => e.kids.some((k) => typeof k !== 'string' && !SKIP.has(k.tag) && (BLOCKISH.has(k.tag) || hasBlock(k)));
const clean = (s: string) => decode(s).replace(/\s+/g, ' ').trim();
const plain = (e: El): string => clean(e.kids.map((k) => (typeof k === 'string' ? k : SKIP.has(k.tag) || hidden(k) ? '' : k.tag === 'br' ? ' ' : plain(k))).join(' ').replace(/ +([,.;:!?])/g, '$1'));

export function resolveHref(raw: string | undefined, base: string, origin: string): string | null {
  const h = (raw ?? '').trim();
  if (!h || h.startsWith('#') || /^(javascript|data|vbscript|file|blob):/i.test(h)) return null;
  if (/^(mailto|tel|sms):/i.test(h)) return h.slice(0, 200);
  try {
    const u = new URL(h, `${origin}${base}`);
    if (u.origin === origin) {
      // the app's list opens with the same filters, and /pick?kind=boat is the app's own page /pick/boat
      const at = u.pathname.replace(/(.)\/$/, '$1'), kind = at === '/pick' ? /^[a-z_]+$/.exec(u.searchParams.get('kind') ?? '')?.[0] : undefined;
      return kind ? `/pick/${kind}` : at === '/book' ? `${at}${u.search.slice(0, 300)}` : at;
    }
    return u.protocol === 'https:' ? u.href.slice(0, 500) : null;
  } catch { return null; }
}
export function resolveImage(raw: string | undefined, origin: string): string | null {
  let s = (raw ?? '').trim();
  if (!s || s.startsWith('data:')) return null;
  try {
    const u = new URL(s, origin);
    // Next's image proxy: use the real file
    if (u.origin === origin && u.pathname === '/_next/image') { const inner = u.searchParams.get('url'); if (!inner) return null; s = inner; }
    const v = new URL(s, origin);
    if (v.protocol !== 'https:' && v.protocol !== 'http:') return null;
    if (/\.(svg|ico)(\?|$)/i.test(v.pathname)) return null;
    return v.href.slice(0, 800);
  } catch { return null; }
}

const tokens = (e: El): string[] => (e.attrs.class ?? '').split(/\s+/).filter(Boolean);
const has = (e: El, c: string) => tokens(e).includes(c);
const all = (e: El, f: (x: El) => boolean, out: El[] = []): El[] => { for (const k of e.kids) if (typeof k !== 'string') { if (f(k)) out.push(k); all(k, f, out); } return out; };
const byClass = (e: El, c: string) => all(e, (x) => has(x, c));
const one = (e: El, c: string): El | null => byClass(e, c)[0] ?? null;
const kidsEl = (e: El): El[] => e.kids.filter((x): x is El => typeof x !== 'string' && !SKIP.has(x.tag) && !hidden(x));
const share = (e: El | null, name: string): number | null => { const m = e ? new RegExp(`${name}\\s*:\\s*([\\d.]+)%`).exec(e.attrs.style ?? '') : null; return m ? Math.min(1, Number(m[1]) / 100) : null; };
/** The lucide icon a site section draws ("house", "key"): the name sits in the SVG's class. */
const lucide = (e: El): string | undefined => {
  const sv = find(e, 'svg'); if (!sv) return undefined;
  for (const m of (sv.attrs.class ?? '').matchAll(/(?:^|\s)lucide-([a-z0-9-]+)/g)) if (m[1] !== 'icon') return m[1]!.replace(/-icon$/, '');
  return undefined;
};
const baseTokens = (e: El) => tokens(e).filter((t) => !t.includes(':'));
const isCapsLine = (e: El) => has(e, 'uppercase') && /(^|\s)tracking-/.test(e.attrs.class ?? '');
/** Dark, paper or plain background of a site section; null resets to plain, undefined says nothing. */
function toneOf(e: El): Tone | null | undefined {
  const c = baseTokens(e).join(' ') + ' ' + (e.attrs.style ?? '');
  if (/bg-\[#0A0A0A\]|bg-black|bg-\[#000\]|bg-\[#000000\]/i.test(c)) return 'dark';
  if (/bg-\[#F8F7F5\]|bg-gray-50|#F8F7F5/i.test(c)) return 'paper';
  if (/(^|\s)bg-(white|background)(\s|$)/.test(c)) return null;
  return undefined;
}
const cols = (e: El): number => { const c = e.attrs.class ?? ''; const m = /(?:lg|xl):grid-cols-(\d)/.exec(c) ?? /md:grid-cols-(\d)/.exec(c) ?? /(?:^|\s)grid-cols-(\d)/.exec(c); return m ? Number(m[1]) : 1; };
const flags = (tag: string): Partial<Run> => (tag === 'strong' || tag === 'b' ? { b: 1 } : tag === 'em' || tag === 'i' ? { i: 1 } : tag === 'code' || tag === 'kbd' ? { code: 1 } : {});
const sameRun = (a: Run, b: Run) => a.href === b.href && a.b === b.b && a.i === b.i && a.code === b.code;

/** The HTML of one public page as a PageDoc. `origin` is the site's own origin; `path` the cleaned request path. */
export function htmlToDoc(html: string, path: string, origin: string): PageDoc {
  const tree = parse(html.slice(0, MAX_HTML));
  const titleEl = find(tree, 'title');
  const docTitle = titleEl ? clean(String(titleEl.kids[0] ?? '')).replace(/\s*[|:]\s*BOOOK.*$/i, '') : '';
  let description: string | null = null;
  (function meta(e: El) { for (const k of e.kids) if (typeof k !== 'string') { if (k.tag === 'meta' && k.attrs.name === 'description' && k.attrs.content) description = clean(k.attrs.content).slice(0, 400); else meta(k); } })(tree);
  const root = find(tree, 'main') ?? find(tree, 'body') ?? tree;

  const out: Block[] = [];
  let truncated = false;
  let tone: Tone | undefined;
  const push = (b: BlockBody) => { if (out.length >= MAX_BLOCKS) { truncated = true; return; } out.push(tone ? { ...b, tone } : b); };
  const href = (r: string | undefined) => resolveHref(r, path, origin);

  const runs = (e: El, acc: Run[] = [], link?: string, fl: Partial<Run> = {}): Run[] => {
    // a grid, and a row of several links, stand on lines of their own
    const look = baseTokens(e), rows = look.includes('grid') || (look.includes('flex') && e.kids.filter((k) => typeof k !== 'string' && k.tag === 'a').length > 1);
    let before: El | null = null;
    for (const k of e.kids) {
      // two parts side by side with nothing between them: the site's style sheet parts them, so words never run together
      const beside = typeof k === 'string' || SKIP.has(k.tag) || hidden(k) ? null : k;
      if (before && beside && acc.length && /[\p{L}\p{N}.)]{2}$/u.test(plain(before)) && /^[$\p{L}\p{N}]{2}/u.test(plain(beside))) acc.push({ t: ' ' });
      before = beside;
      if (typeof k === 'string') { const t = decode(k).replace(/\s+/g, ' '); if (t) acc.push({ t, ...(link ? { href: link } : {}), ...fl } as Run); continue; }
      if (SKIP.has(k.tag) || hidden(k)) continue;
      if (k.tag === 'br') { acc.push({ t: ' ' }); continue; }
      if (k.tag === 'img') continue;
      // two parts of a row drawn as blocks (a car's name, its facts, its price) go on their own lines, not run together
      const apart = rows || BLOCKISH.has(k.tag) || baseTokens(k).some((t) => t === 'block' || t === 'flex' || t === 'grid');
      if (apart && acc.length) acc.push({ t: '\n' });
      runs(k, acc, k.tag === 'a' ? href(k.attrs.href) ?? link : link, { ...fl, ...flags(k.tag) });
      if (apart) acc.push({ t: '\n' });
    }
    return acc;
  };
  const tidy = (rs: Run[]): Run[] => {
    const o: Run[] = [];
    for (const r of rs) { const last = o[o.length - 1]; if (last && sameRun(last, r)) last.t += r.t; else o.push({ ...r }); }
    const joined = o.map((r) => ({ ...r, t: r.t.replace(/\s*\n\s*/g, '\n').replace(/[^\S\n]+/g, ' ') })).filter((r) => r.t !== '');
    if (joined.length) { joined[0]!.t = joined[0]!.t.trimStart(); joined[joined.length - 1]!.t = joined[joined.length - 1]!.t.trimEnd(); }
    let len = 0;
    return joined.filter((r) => r.t.trim() !== '' || r.href === undefined).map((r) => { const t = r.t.slice(0, Math.max(0, MAX_TEXT - len)); len += t.length; return { ...r, t }; }).filter((r) => r.t !== '');
  };
  const para = (e: El) => { const r = tidy(runs(e)); if (r.some((x) => x.t.trim())) push({ type: 'paragraph', runs: r }); };
  const imgBlock = (e: El): BlockBody | null => {
    const src = resolveImage(e.attrs.src ?? (e.attrs.srcset ?? '').split(/\s+/)[0], origin);
    if (!src) return null;
    const w = Number(e.attrs.width), h = Number(e.attrs.height);
    return { type: 'image', src, alt: clean(e.attrs.alt ?? '').slice(0, 300), ...(w > 0 && h > 0 ? { ratio: Math.round((w / h) * 100) / 100 } : {}) };
  };
  const img = (e: El) => { const b = imgBlock(e); if (b) push(b); };

  const linesOf = (a: El) => tidy(runs(a)).map((r) => r.t).join('').split('\n').map((t) => t.trim()).filter(Boolean);
  const isCard = (a: El) => hasBlock(a) || (baseTokens(a).includes('block') && linesOf(a).length > 1);
  const card = (a: El, link: string) => {
    const h = ['h2', 'h3', 'h4', 'h5'].map((t) => find(a, t)).find(Boolean);
    const p = find(a, 'p');
    const im = find(a, 'img');
    // a card drawn with spans has no heading: its first line is the name, the others stand below it
    // (words that lie on the picture, "Example picture", go last: they are not the name)
    const on = all(a, (x) => x.attrs['data-note'] !== undefined)[0], note = on ? plain(on) : '';
    const [first = '', ...rest] = h || p ? [plain(h ?? a)] : [...linesOf(a).filter((l) => l !== note), ...(note ? [note] : [])];
    const title = first.slice(0, 200);
    if (!title) return;
    const text = p ? plain(p).slice(0, 400) : rest.length ? rest.join('\n').slice(0, 400) : undefined;
    const image = im ? resolveImage(im.attrs.src, origin) ?? undefined : undefined;
    const last = out[out.length - 1];
    const c = { title, ...(text && text !== title ? { text } : {}), href: link, ...(image ? { image } : {}) };
    if (last?.type === 'link-cards' && last.tone === tone) last.cards.push(c); else push({ type: 'link-cards', cards: [c] });
  };

  /** A link drawn as a button on the site (padding plus a fill or a border). */
  const buttonOf = (a: El): { label: string; href: string; style: 'solid' | 'outline' } | null => {
    if (a.tag !== 'a' || hasBlock(a)) return null;
    const link = href(a.attrs.href); const label = plain(a).slice(0, 80);
    const b = baseTokens(a);
    if (!link || !label || !b.some((t) => /^px-\d/.test(t)) || !b.some((t) => t.startsWith('bg-') || t === 'border' || t.startsWith('border-'))) return null;
    return { label, href: link, style: !b.some((t) => t.startsWith('bg-')) ? 'outline' : 'solid' };
  };
  /** A paragraph that is only buttons: one or a row of them. */
  const rowOfButtons = (e: El) => {
    const one = soleButton(e); if (one) return [one];
    const kids = e.kids.filter((x) => typeof x !== 'string' || x.trim());
    const all = kids.map((x) => (typeof x === 'string' ? null : buttonOf(x)));
    return all.length > 1 && all.every((x) => !!x) ? (all as Array<NonNullable<(typeof all)[number]>>) : null;
  };
  const soleButton = (e: El) => {
    const parts = e.kids.filter((x) => typeof x !== 'string' || x.trim() !== '');
    const only = parts[0];
    return parts.length === 1 && only && typeof only !== 'string' ? buttonOf(only) : null;
  };

  const tableOf = (k: El): { head: string[]; rows: string[][] } | null => {
    const trs: El[] = []; (function g(x: El) { for (const c of x.kids) if (typeof c !== 'string') { if (c.tag === 'tr') trs.push(c); else if (!SKIP.has(c.tag)) g(c); } })(k);
    const cells = trs.map((tr) => tr.kids.filter((c): c is El => typeof c !== 'string' && (c.tag === 'td' || c.tag === 'th')));
    const rows = cells.map((r) => r.map(plain));
    const head = cells[0]?.length && cells[0].every((c) => c.tag === 'th') && cells.length > 1 ? rows.shift()! : [];
    return rows.length || head.length ? { head, rows: rows.slice(0, 200) } : null;
  };

  // The kit's SEO board (REQ-081): stat tiles, score dial, bars and columns, spec tiles, dated rows, swatches, chips.
  const statsOf = (ul: El): Stat[] => byClass(ul, 'vz-stat').map((li) => {
    const v = one(li, 'vz-stat__v'); const b = v ? find(v, 'b') : null; const sm = v ? find(v, 'small') : null; const l = one(li, 'vz-stat__l');
    const m = one(li, 'vz-meter'); const fill = m ? find(m, 'span') : null;
    const meter = share(fill, '--w');
    return { value: b ? plain(b) : '', ...(sm ? { unit: plain(sm) } : {}), label: l ? plain(l) : '', ...(meter !== null ? { meter } : {}) };
  }).filter((x) => x.value && x.label);
  const gaugeOf = (g: El) => {
    const n = one(g, 'vz-gauge__n'); const b = n ? find(n, 'b') : null; const sm = n ? find(n, 'small') : null; const cap = find(g, 'figcaption');
    const value = b ? Number(plain(b)) : NaN; const max = Number(/of\s+(\d+)/.exec(sm ? plain(sm) : '')?.[1] ?? 100);
    return Number.isFinite(value) ? { value, max, label: cap ? plain(cap) : '' } : undefined;
  };
  const boardOf = (c: El): Board => {
    const h = find(c, 'h2'); const title = h ? plain(h) : '';
    const stats = byClass(c, 'vz-stats')[0]; const gauge = byClass(c, 'vz-gauge')[0]; const bars = byClass(c, 'vz-bars')[0]; const colsEl = byClass(c, 'vz-cols')[0];
    const specs = byClass(c, 'vz-specs')[0]; const chips = byClass(c, 'vz-chips'); const time = byClass(c, 'vz-time')[0]; const sw = byClass(c, 'vz-swatches')[0]; const tb = byClass(c, 'vz-table')[0];
    const paras: string[] = [];
    const lead = one(c, 'vz-card__lead'); if (lead) paras.push(plain(lead));
    const more = one(c, 'vz-more__body'); if (more) for (const p of all(more, (x) => x.tag === 'p')) paras.push(plain(p));
    const chart = bars
      ? { caption: plain(find(bars, 'figcaption') ?? bars), columns: false, bars: all(bars, (x) => x.tag === 'li').map((li) => ({ label: plain(one(li, 'vz-bars__label') ?? li), value: plain(one(li, 'vz-bars__value') ?? li), share: share(one(li, 'vz-bars__fill'), '--w') ?? 0.5 })) }
      : colsEl ? { caption: plain(find(colsEl, 'figcaption') ?? colsEl), columns: true, bars: all(colsEl, (x) => x.tag === 'li').map((li) => ({ label: plain(one(li, 'vz-cols__x') ?? li), value: plain(one(li, 'vz-cols__v') ?? li), share: share(one(li, 'vz-cols__bar'), '--h') ?? 0.5 })) } : undefined;
    const t = tb ? tableOf(tb) : null;
    const chipLinks = chips.flatMap((u) => all(u, (x) => x.tag === 'a')).map((a) => ({ label: plain(a), href: href(a.attrs.href) ?? '' })).filter((x) => x.label && x.href);
    return {
      title, icon: t || chart ? 'chart' : chipLinks.length ? 'arrow' : /coming soon| in |^About /i.test(title) ? 'pin' : /Planning this for/i.test(title) ? 'users' : 'check',
      ...(has(c, 'vz-card--wide') ? { wide: true } : {}), paras,
      ...(stats ? { stats: statsOf(stats) } : {}), ...(gauge ? { gauge: gaugeOf(gauge) } : {}), ...(chart ? { chart } : {}),
      ...(specs ? { specs: all(specs, (x) => x.tag === 'div').map((d): [string, string] => [plain(find(d, 'dt') ?? d), plain(find(d, 'dd') ?? d)]) } : {}),
      ...(chipLinks.length ? { chips: chipLinks } : {}),
      ...(time ? { timeline: all(time, (x) => x.tag === 'li').map((li) => { const a = find(li, 'a'); const w = one(li, 'vz-time__when'); const sub = one(li, 'vz-time__sub'); const b = find(li, 'b');
        return { ...(w ? { when: plain(w) } : {}), title: plain(b ?? li), ...(sub ? { sub: plain(sub) } : {}), ...(a && href(a.attrs.href) ? { href: href(a.attrs.href)! } : {}) }; }) } : {}),
      ...(sw ? { swatches: all(sw, (x) => x.tag === 'li').map((li) => { const chip = one(li, 'vz-swatch'); const code = find(li, 'small'); const col = /--c\s*:\s*(#[0-9a-f]{3,8})/i.exec(chip?.attrs.style ?? '')?.[1];
        return { name: plain(find(li, 'b') ?? li), ...(code ? { code: plain(code) } : {}), ...(col ? { colour: col } : {}) }; }) } : {}),
      ...(t ? { table: t } : {})
    };
  };

  /** A grid of sections each with a heading: steps when they are numbered 1, 2, 3, otherwise feature cards. Sections with a list
   *  of their own (places to choose from) are drawn whole, one after the other. */
  const grid = (k: El): boolean => {
    if (!/(^|\s)grid(\s|$)/.test(k.attrs.class ?? '')) return false;
    const items = kidsEl(k);
    if (items.length < 2 || !items.every((i) => ['h2', 'h3', 'h4', 'h5'].some((t) => find(i, t))) || items.some((i) => find(i, 'img') || find(i, 'ul'))) return false;
    const head = (i: El) => plain(['h2', 'h3', 'h4', 'h5'].map((t) => find(i, t)).find(Boolean)!).slice(0, 200);
    const body = (i: El) => { const p = find(i, 'p'); const t = p ? plain(p).slice(0, 400) : ''; return t ? { text: t } : {}; };
    const nums = items.map((i) => { const sp = all(i, (x) => x.tag === 'span').find((x) => /^\d{1,2}$/.test(plain(x))); return sp ? plain(sp) : null; });
    if (nums.every((x, n) => Number(x) === n + 1)) push({ type: 'steps', items: items.map((i, n) => ({ n: nums[n]!, title: head(i), ...body(i) })) });
    else push({ type: 'features', variant: items.every((i) => has(i, 'border') || baseTokens(i).some((t) => t.startsWith('border'))) ? 'card' : 'plain', cols: cols(k),
      items: items.map((i) => { const a = i.tag === 'a' ? i : find(i, 'a'); const link = a ? href(a.attrs.href) : null; const ic = lucide(i); return { ...(ic ? { icon: ic } : {}), title: head(i), ...body(i), ...(link ? { href: link } : {}) }; }) });
    return true;
  };

  const visit = (k: El, buf: { el: El }, flush: () => void) => {
    const saved = tone;
    const t0 = toneOf(k); if (t0 !== undefined) tone = t0 ?? undefined;
    const t = k.tag;
    try {
      if (k.attrs.id === 'calculator') { flush(); push({ type: 'widget', kind: 'calculator' }); return; }
      if (has(k, 'vz-glance')) { flush(); const h = find(k, 'h2'); const g = byClass(k, 'vz-gauge')[0]; const st = statsOf(k);
        if (g) { const gv = gaugeOf(g); if (gv) push({ type: 'board', board: { title: h ? plain(h) : '', icon: 'gauge', paras: [], gauge: gv } }); }
        if (st.length) push({ type: 'stats', ...(h ? { title: plain(h) } : {}), items: st }); return; }
      // pick a kind: one card for each, a kind with nothing to offer has no link (kit by-category)
      if (has(k, 'knd')) { flush(); const h = find(k, 'h2'), p = find(k, 'p'); if (h) push({ type: 'heading', level: 2, text: plain(h) }); if (p) para(p);
        push({ type: 'features', variant: 'card', cols: 2, tiles: true, items: all(k, (x) => x.tag === 'li').map((li) => { const a = find(li, 'a'), to = a ? href(a.attrs.href) : null, text = all(li, (x) => x.tag === 'span').map(plain).filter(Boolean).join('\n'); return { title: plain(find(li, 'strong') ?? li), ...(text ? { text } : {}), ...(to ? { href: to } : {}) }; }) }); return; }
      if (has(k, 'vz-card')) { flush(); const b = boardOf(k); if (b.title) push({ type: 'board', board: b }); return; }
      if (t === 'a') {
        const link = href(k.attrs.href);
        const btn = buttonOf(k);
        if (btn) { flush(); push({ type: 'button', ...btn }); }
        else if (hasBlock(k) || (find(k, 'img') && find(k, 'h3'))) { flush(); if (link) card(k, link); else walk(k); }
        else buf.el.kids.push(k);
        return;
      }
      if (!BLOCKISH.has(t)) { buf.el.kids.push(k); return; }
      flush();
      if (t === 'h1') push({ type: 'hero', title: plain(k).slice(0, 300) });
      else if (/^h[2-6]$/.test(t)) { const x = plain(k).slice(0, 300); if (x) push({ type: 'heading', level: Math.min(4, Number(t[1])) as 2 | 3 | 4, text: x }); }
      else if (t === 'p' && isCapsLine(k)) { const x = plain(k).slice(0, 120); if (x) push({ type: 'eyebrow', text: x }); }
      else if (t === 'p' || t === 'blockquote' || t === 'pre' || t === 'dt' || t === 'dd' || t === 'address') { const b = t === 'p' ? rowOfButtons(k) : null; if (b) b.forEach((x) => push({ type: 'button', ...x })); else para(k); }
      else if (t === 'img') img(k);
      else if (t === 'picture' || t === 'figure') { const i = find(k, 'img'); if (i) img(i); const c = find(k, 'figcaption'); if (c) para(c); }
      else if (t === 'ul' || t === 'ol') {
        const items = k.kids.filter((x): x is El => typeof x !== 'string' && x.tag === 'li' && !hidden(x));
        const cards = items.every((li) => { const a = find(li, 'a'); return a && isCard(a) && href(a.attrs.href); });
        if (isCapsLine(k)) { const xs = items.map((li) => plain(li)).filter(Boolean); if (xs.length) push({ type: 'ticker', items: xs.slice(0, 12) }); }
        else if (cards && items.length) items.forEach((li) => { const a = find(li, 'a')!; card(a, href(a.attrs.href)!); });
        else {
          const rows = items.map((li) => tidy(runs(li))).filter((r) => r.length);
          if (rows.length) push({ type: 'list', ordered: t === 'ol', items: rows.slice(0, 200) });
        }
      } else if (t === 'table') { const tb = tableOf(k); if (tb) push({ type: 'table', ...tb }); }
      else if (t === 'details') {
        const s = find(k, 'summary');
        const body: El = { tag: 'div', attrs: {}, kids: k.kids.filter((x) => x !== s) };
        const q = s ? plain(s) : '';
        const a = tidy(runs(body));
        if (q) { const last = out[out.length - 1]; const it = { q, a }; if (last?.type === 'faq' && last.tone === tone) last.items.push(it); else push({ type: 'faq', items: [it] }); }
      } else if (t === 'nav') {
        if (/breadcrumb/i.test(k.attrs['aria-label'] ?? '')) {
          const items: Array<{ label: string; href?: string }> = [];
          (function g(x: El) { for (const c of x.kids) if (typeof c !== 'string') { if (c.tag === 'a') items.push({ label: plain(c), href: href(c.attrs.href) ?? undefined }); else if (c.attrs['aria-current'] === 'page') items.push({ label: plain(c) }); else g(c); } })(k);
          const crumbs = items.filter((i) => i.label).slice(0, 8);
          if (crumbs.length) push({ type: 'breadcrumb', items: crumbs });
        }
      } else if (t === 'hr') { /* spacing only */ }
      else if (t === 'div' && kidsEl(k).length >= 2 && kidsEl(k).every((x) => has(x, 'rounded-full')) && !plain(k)) push({ type: 'dots' });
      else if (!grid(k)) walk(k);
    } finally { tone = saved; }
  };

  function walk(e: El) {
    const buf = { el: { tag: 'span', attrs: {}, kids: [] } as El };
    const flush = () => { if (buf.el.kids.length) { para(buf.el); buf.el = { tag: 'span', attrs: {}, kids: [] }; } };
    for (const k of e.kids) {
      if (typeof k === 'string') { buf.el.kids.push(k); continue; }
      if (SKIP.has(k.tag) || hidden(k)) continue;
      visit(k, buf, flush);
    }
    flush();
  }
  walk(root);
  const blocks = shape(out);
  const lead = blocks.find((b): b is Extract<Block, { type: 'button' }> => b.type === 'button' && b.style === 'solid') ?? blocks.find((b): b is Extract<Block, { type: 'cta' }> => b.type === 'cta');
  return { path, title: docTitle, description, blocks, truncated, ...(lead ? { sticky: { label: lead.label, href: lead.href } } : {}) };
}

/** Three or more short lines in a row with no full stop are a list the site draws as tiles (what the service covers). */
function lines(blocks: Block[]): Block[] {
  const o: Block[] = [];
  const short = (b: Block | undefined): b is Extract<Block, { type: 'paragraph' }> => { const t = b?.type === 'paragraph' ? b.runs.map((r) => r.t).join('').trim() : ''; return b?.type === 'paragraph' && t.length > 0 && t.length <= 60 && !/[.?!:]$/.test(t) && !b.runs.some((r) => r.href); };
  for (let i = 0; i < blocks.length; i++) {
    let n = i; while (short(blocks[n])) n++;
    if (n - i < 3) { o.push(blocks[i]!); continue; }
    const run = blocks.slice(i, n).filter(short), tone = run[0]!.tone;
    o.push({ type: 'list', ordered: false, items: run.map((b) => b.runs), ...(tone ? { tone } : {}) }); i = n - 1;
  }
  return o;
}

/** Folds an eyebrow, an image and a lead into the hero, joins a heading, a line and a lone link or button into a call to action, drops duplicates. */
export function shape(input: Block[]): Block[] {
  const blocks = lines(input);
  const o: Block[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i]!;
    if (b.type === 'hero') {
      let prev = o[o.length - 1];
      const hero: Block = { ...b };
      if (prev?.type === 'image') { hero.image = prev.src; o.pop(); prev = o[o.length - 1]; }
      if (prev?.type === 'eyebrow') { hero.eyebrow = prev.text; o.pop(); prev = o[o.length - 1]; if (!hero.image && prev?.type === 'image') { hero.image = prev.src; o.pop(); } }
      const next = blocks[i + 1];
      if (next?.type === 'paragraph') { const t = next.runs.map((r) => r.t).join(''); if (t.length <= 400) { hero.sub = t; i++; } }
      o.push(hero); continue;
    }
    if (b.type === 'heading' && b.level <= 3) {
      // a title whose part has nothing the app draws (a bar of links, a form) would stand alone over the next title
      const after = blocks[i + 1];
      if (after?.type === 'heading' && after.level <= b.level) continue;
      const n1 = blocks[i + 1], n2 = blocks[i + 2];
      const lone = (x: Block | undefined): { label: string; href: string; style?: 'solid' | 'outline' } | null => {
        if (x?.type === 'button') return { label: x.label, href: x.href, style: x.style };
        return x?.type === 'paragraph' && x.runs.length === 1 && x.runs[0]!.href && x.runs[0]!.t.length <= 40 ? { label: x.runs[0]!.t, href: x.runs[0]!.href! } : null;
      };
      const l1 = lone(n1);
      if (l1) { o.push({ type: 'cta', title: b.text, ...l1, ...(b.tone ? { tone: b.tone } : {}) }); i += 1; continue; }
      const l2 = lone(n2);
      if (n1?.type === 'paragraph' && l2) { o.push({ type: 'cta', title: b.text, text: n1.runs.map((r) => r.t).join(''), ...l2, ...(b.tone ? { tone: b.tone } : {}) }); i += 2; continue; }
    }
    o.push(b);
  }
  return o;
}
