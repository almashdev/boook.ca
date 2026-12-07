// The native app's page document (REQ-094, content slice). The server fetches the site's own server-rendered HTML for a
// public path and turns it into typed blocks here; the app draws the blocks natively. Pure code: no server or React import,
// so it runs under node --test. Only an allow-list of tags is read; scripts, styles, forms and hidden parts are dropped.

export type Run = { t: string; href?: string };
export type Block =
  | { type: 'breadcrumb'; items: Array<{ label: string; href?: string }> }
  | { type: 'hero'; title: string; sub?: string; image?: string }
  | { type: 'heading'; level: 2 | 3 | 4; text: string }
  | { type: 'paragraph'; runs: Run[] }
  | { type: 'list'; ordered: boolean; items: Run[][] }
  | { type: 'image'; src: string; alt: string }
  | { type: 'table'; head: string[]; rows: string[][] }
  | { type: 'faq'; items: Array<{ q: string; a: Run[] }> }
  | { type: 'link-cards'; cards: Array<{ title: string; text?: string; href: string; image?: string }> }
  | { type: 'cta'; title: string; text?: string; label: string; href: string };
export interface PageDoc { path: string; title: string; description: string | null; blocks: Block[]; truncated: boolean }

export const MAX_HTML = 1_500_000;
export const MAX_BLOCKS = 400;
const MAX_TEXT = 4000;
const MAX_NODES = 40_000;

/** Public content sections the app may read (the first path segment). Everything else is refused. */
export const CONTENT_ROOTS = ['about', 'faq', 'guide', 'guides', 'notes', 'privacy', 'terms', 'cancellation-policy', 'how-it-works', 'services', 'partners', 'owners', 'host', 'for', 'in', 'rentals', 'stays', 'cars', 'boats', 'car-models', 'chauffeur', 'tickets', 'compare', 'q', 'link-expired'] as const;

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
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>|<![^>]*>/g;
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
    if (u.origin === origin) return u.pathname.replace(/(.)\/$/, '$1');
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
  const push = (b: Block) => { if (out.length >= MAX_BLOCKS) { truncated = true; return; } out.push(b); };
  const href = (r: string | undefined) => resolveHref(r, path, origin);

  const runs = (e: El, acc: Run[] = [], link?: string): Run[] => {
    for (const k of e.kids) {
      if (typeof k === 'string') { const t = decode(k).replace(/\s+/g, ' '); if (t) acc.push({ t, ...(link ? { href: link } : {}) }); continue; }
      if (SKIP.has(k.tag) || hidden(k)) continue;
      if (k.tag === 'br') { acc.push({ t: ' ' }); continue; }
      if (k.tag === 'img') continue;
      runs(k, acc, k.tag === 'a' ? href(k.attrs.href) ?? link : link);
    }
    return acc;
  };
  const tidy = (rs: Run[]): Run[] => {
    const o: Run[] = [];
    for (const r of rs) { const last = o[o.length - 1]; if (last && last.href === r.href) last.t += r.t; else o.push({ ...r }); }
    const joined = o.map((r) => ({ ...r, t: r.t.replace(/\s+/g, ' ') })).filter((r) => r.t !== '');
    if (joined.length) { joined[0]!.t = joined[0]!.t.trimStart(); joined[joined.length - 1]!.t = joined[joined.length - 1]!.t.trimEnd(); }
    let len = 0;
    return joined.filter((r) => r.t.trim() !== '' || r.href === undefined).map((r) => { const t = r.t.slice(0, Math.max(0, MAX_TEXT - len)); len += t.length; return { ...r, t }; }).filter((r) => r.t !== '');
  };
  const para = (e: El) => { const r = tidy(runs(e)); if (r.some((x) => x.t.trim())) push({ type: 'paragraph', runs: r }); };
  const img = (e: El) => {
    const src = resolveImage(e.attrs.src ?? (e.attrs.srcset ?? '').split(/\s+/)[0], origin);
    if (src) push({ type: 'image', src, alt: clean(e.attrs.alt ?? '').slice(0, 300) });
  };

  const card = (a: El, link: string) => {
    const h = ['h2', 'h3', 'h4', 'h5'].map((t) => find(a, t)).find(Boolean);
    const p = find(a, 'p');
    const im = find(a, 'img');
    const title = (h ? plain(h) : plain(a)).slice(0, 200);
    if (!title) return;
    const text = p ? plain(p).slice(0, 400) : undefined;
    const image = im ? resolveImage(im.attrs.src, origin) ?? undefined : undefined;
    const last = out[out.length - 1];
    const c = { title, ...(text && text !== title ? { text } : {}), href: link, ...(image ? { image } : {}) };
    if (last?.type === 'link-cards') last.cards.push(c); else push({ type: 'link-cards', cards: [c] });
  };

  const walk = (e: El) => {
    let buf: El = { tag: 'span', attrs: {}, kids: [] };
    const flush = () => { if (buf.kids.length) { para(buf); buf = { tag: 'span', attrs: {}, kids: [] }; } };
    for (const k of e.kids) {
      if (typeof k === 'string') { buf.kids.push(k); continue; }
      if (SKIP.has(k.tag) || hidden(k)) continue;
      const t = k.tag;
      if (t === 'a') {
        const link = href(k.attrs.href);
        if (hasBlock(k) || find(k, 'img') && find(k, 'h3')) { flush(); if (link) card(k, link); else walk(k); } else buf.kids.push(k);
      } else if (!BLOCKISH.has(t)) buf.kids.push(k);
      else {
        flush();
        if (t === 'h1') push({ type: 'hero', title: plain(k).slice(0, 300) });
        else if (/^h[2-6]$/.test(t)) { const x = plain(k).slice(0, 300); if (x) push({ type: 'heading', level: Math.min(4, Number(t[1])) as 2 | 3 | 4, text: x }); }
        else if (t === 'p' || t === 'blockquote' || t === 'pre' || t === 'dt' || t === 'dd' || t === 'address') para(k);
        else if (t === 'img') img(k);
        else if (t === 'picture' || t === 'figure') { const i = find(k, 'img'); if (i) img(i); const c = find(k, 'figcaption'); if (c) para(c); }
        else if (t === 'ul' || t === 'ol') {
          const items = k.kids.filter((x): x is El => typeof x !== 'string' && x.tag === 'li' && !hidden(x));
          const cards = items.every((li) => { const a = find(li, 'a'); return a && hasBlock(a) && href(a.attrs.href); });
          if (cards && items.length) items.forEach((li) => { const a = find(li, 'a')!; card(a, href(a.attrs.href)!); });
          else {
            const rows = items.map((li) => tidy(runs(li))).filter((r) => r.length);
            if (rows.length) push({ type: 'list', ordered: t === 'ol', items: rows.slice(0, 200) });
          }
        } else if (t === 'table') {
          const trs: El[] = []; (function g(x: El) { for (const c of x.kids) if (typeof c !== 'string') { if (c.tag === 'tr') trs.push(c); else if (!SKIP.has(c.tag)) g(c); } })(k);
          const cells = trs.map((tr) => tr.kids.filter((c): c is El => typeof c !== 'string' && (c.tag === 'td' || c.tag === 'th')));
          const rows = cells.map((r) => r.map(plain));
          const head = cells[0]?.length && cells[0].every((c) => c.tag === 'th') ? rows.shift()! : [];
          if (rows.length || head.length) push({ type: 'table', head, rows: rows.slice(0, 200) });
        } else if (t === 'details') {
          const s = find(k, 'summary');
          const body: El = { tag: 'div', attrs: {}, kids: k.kids.filter((x) => x !== s) };
          const q = s ? plain(s) : '';
          const a = tidy(runs(body));
          if (q) { const last = out[out.length - 1]; const it = { q, a }; if (last?.type === 'faq') last.items.push(it); else push({ type: 'faq', items: [it] }); }
        } else if (t === 'nav') {
          if (/breadcrumb/i.test(k.attrs['aria-label'] ?? '')) {
            const items: Array<{ label: string; href?: string }> = [];
            (function g(x: El) { for (const c of x.kids) if (typeof c !== 'string') { if (c.tag === 'a') items.push({ label: plain(c), href: href(c.attrs.href) ?? undefined }); else if (c.attrs['aria-current'] === 'page') items.push({ label: plain(c) }); else g(c); } })(k);
            const crumbs = items.filter((i) => i.label).slice(0, 8);
            if (crumbs.length) push({ type: 'breadcrumb', items: crumbs });
          }
        } else if (t === 'hr') { /* spacing only */ }
        else walk(k);
      }
    }
    flush();
  };
  walk(root);
  return { path, title: docTitle, description, blocks: shape(out), truncated };
}

/** Folds an image and a lead into the hero, joins a heading, a line and a lone link into a call to action, drops duplicates. */
export function shape(blocks: Block[]): Block[] {
  const o: Block[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i]!;
    if (b.type === 'hero') {
      const prev = o[o.length - 1];
      const hero: Block = { ...b };
      if (prev?.type === 'image') { hero.image = prev.src; o.pop(); }
      const next = blocks[i + 1];
      if (next?.type === 'paragraph') { const t = next.runs.map((r) => r.t).join(''); if (t.length <= 400) { hero.sub = t; i++; } }
      o.push(hero); continue;
    }
    if (b.type === 'heading' && b.level <= 3) {
      const n1 = blocks[i + 1], n2 = blocks[i + 2];
      const lone = (x: Block | undefined) => (x?.type === 'paragraph' && x.runs.length === 1 && x.runs[0]!.href && x.runs[0]!.t.length <= 40 ? x.runs[0]! : null);
      const l1 = lone(n1);
      if (l1) { o.push({ type: 'cta', title: b.text, label: l1.t, href: l1.href! }); i += 1; continue; }
      const l2 = lone(n2);
      if (n1?.type === 'paragraph' && l2) { o.push({ type: 'cta', title: b.text, text: n1.runs.map((r) => r.t).join(''), label: l2.t, href: l2.href! }); i += 2; continue; }
    }
    o.push(b);
  }
  return o;
}
