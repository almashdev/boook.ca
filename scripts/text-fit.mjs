// What a person would call "text overlapping" or "cut off", read from the laid out page. Runs inside the browser:
// page.evaluate(textFit). Used by check-text-fit.mjs (smoke) and free of imports so it can be sent to the page as it is.
export function textFit() {
  const out = [], vw = document.documentElement.clientWidth, items = [];
  const say = (e) => (e.textContent || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 50);
  const styles = new Map(), css = (e) => { let s = styles.get(e); if (!s) styles.set(e, s = getComputedStyle(e)); return s; };
  const solid = (e) => { const c = css(e), m = /rgba?\([^)]*?(?:,|\/)\s*([\d.]+)\)$/.exec(c.backgroundColor); return c.backgroundImage !== 'none' || (c.backgroundColor !== 'transparent' && !(c.backgroundColor.startsWith('rgba') && m && Number(m[1]) < 0.7)); };
  // the part of a box its scrolling and clipping parents let through, or null when nothing of it is painted
  const seen = (el, r) => {
    let b = { l: r.left, t: r.top, r: r.right, b: r.bottom }, pos = css(el).position;
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const c = css(e); if (c.visibility === 'hidden' || c.display === 'none' || Number(c.opacity) < 0.1) return null;
      if ((c.overflowX !== 'visible' || c.overflowY !== 'visible') && pos !== 'fixed' && e !== document.body && c.display !== 'inline') { const p = e.getBoundingClientRect(); b = { l: Math.max(b.l, p.left), t: Math.max(b.t, p.top), r: Math.min(b.r, p.right), b: Math.min(b.b, p.bottom) }; }
      if (/inset\(50%\)|rect\(0/.test(`${c.clipPath} ${c.clip}`)) return null;
      if (c.position === 'fixed') pos = 'fixed';
    }
    return b.r - b.l > 2 && b.b - b.t > 2 ? b : null;
  };
  // the floating layer an element belongs to (a menu, a sheet, the header): text of two layers may cross when a person scrolls
  const layer = (el) => { for (let e = el; e; e = e.parentElement) if (['fixed', 'sticky'].includes(css(e).position) || e.tagName === 'DIALOG') return e; return null; };
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const el = n.parentElement; if (!n.data.trim() || !el || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|OPTION|TEXTAREA|TITLE)$/i.test(el.tagName) || el.closest('details:not([open]) > :not(summary)')) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    for (const r of range.getClientRects()) { if (r.width < 2 || r.height < 2) continue; const b = seen(el, r); if (b) items.push({ el, b, cut: r.height * 0.28, layer: layer(el), text: n.data.trim().slice(0, 40) }); }
    const size = parseFloat(css(el).fontSize); if (size < 11.9 && !el.closest('svg,[aria-hidden=true]') && seen(el, el.getBoundingClientRect())) out.push(`small ${size}px: ${n.data.trim().slice(0, 40)}`);
  }
  items.sort((a, b) => a.b.t - b.b.t);
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length && items[j].b.t < items[i].b.b; j++) {
    const a = items[i], c = items[j]; if (a.el === c.el || a.layer !== c.layer) continue;
    const x = Math.min(a.b.r, c.b.r) - Math.max(a.b.l, c.b.l), y = Math.min(a.b.b - a.cut, c.b.b - c.cut) - Math.max(a.b.t + a.cut, c.b.t + c.cut);
    if (x < 3 || y < 2) continue;
    // a card, a menu or a badge with its own background hides what is under it: that is not text on text
    const over = (p, q) => { for (let e = p; e && !e.contains(q); e = e.parentElement) if (solid(e) && ['absolute', 'relative', 'fixed', 'sticky'].includes(css(e).position)) return true; return false; };
    if (over(a.el, c.el) || over(c.el, a.el)) continue;
    out.push(`overlap: "${a.text}" x "${c.text}"`);
  }
  for (const e of document.querySelectorAll('button,a,h1,h2,h3,h4,p,td,th,li,span,label,dt,dd,summary,legend,div')) {
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) continue;
    const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || !seen(e, r)) continue;
    const c = css(e);
    if (c.overflowX !== 'visible' && c.overflowX !== 'auto' && c.overflowX !== 'scroll' && c.display !== 'inline' && e.scrollWidth > e.clientWidth + 2 && c.textOverflow !== 'ellipsis') out.push(`cut: ${say(e)}`);
    if (c.display !== 'inline' && (c.overflowY === 'hidden' || c.overflowY === 'clip') && e.scrollHeight > e.clientHeight + 4 && c.webkitLineClamp === 'none') out.push(`cut below: ${say(e)}`);
    if (e.tagName === 'BUTTON' && e.scrollWidth > e.clientWidth + 3) out.push(`cut button: ${say(e)}`);
    let held = false; for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (css(p).overflowX !== 'visible') { held = true; break; }
    if (!held && (r.right > vw + 2 || r.left < -2) && css(e).position !== 'fixed') out.push(`off the side: ${say(e)}`);
  }
  // a button with only an icon has no text to measure: it must be inside the window too, unless its row scrolls
  for (const e of document.querySelectorAll('button,a[href],summary,input:not([type=hidden]),select,textarea')) {
    const r = e.getBoundingClientRect(); if (r.width < 8 || r.height < 8 || (r.right <= vw + 2 && r.left >= -2) || !e.checkVisibility()) continue;
    let slides = false; for (let p = e.parentElement; p; p = p.parentElement) if (['auto', 'scroll'].includes(css(p).overflowX) && p !== document.body && p.scrollWidth > p.clientWidth) { slides = true; break; }
    if (!slides && !(r.right <= 0)) out.push(`button off the side: ${say(e) || e.getAttribute('name') || e.className}`);
  }
  if (document.documentElement.scrollWidth > vw) out.push(`page is ${document.documentElement.scrollWidth} wide on a ${vw} screen`);
  return [...new Set(out)];
}
