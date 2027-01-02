import 'server-only';
import type { PDFImage } from 'pdf-lib';
import { THEME } from '../../../emails/src/theme';

// One small page writer for the documents people keep: receipts, signed agreements, statements and year summaries. Letter
// size, the BOOOK name on top, a footer with the page number. pdf-lib loads only when a document is made.
export interface Page { text(v: string, o?: { size?: number; b?: boolean; grey?: boolean; indent?: number }): void; h(v: string): void; rule(): void; gap(n?: number): void; pair(a: string, b: string, o?: { b?: boolean }): void;
  table(head: string[], rows: string[][], widths: number[]): void;
  /** a picture inside a box of this size, on one page with the `keep` points that follow it */ image(img: PDFImage, maxW: number, maxH: number, keep: number): void }
const W = 612, H = 792, M = 48, FOOT = 40;
// the standard fonts hold Western letters (accents included); anything else shows as a question mark
const clean = (v: string) => v.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[\u2022\u00B7]/g, '-').replace(/[^\x20-\x7E\u00A1-\u00FF\n]/g, '?');

// A drawn signature as its PNG bytes, or null when it is not a PNG of a sensible size (a browser sends about 600 by 180).
function pngBytes(url: string | null | undefined): Uint8Array | null {
  const b = url?.startsWith('data:image/png;base64,') ? Buffer.from(url.slice(22), 'base64') : null;
  return b && b.length > 24 && b.readUInt32BE(0) === 0x89504e47 && b.readUInt32BE(16) <= 4000 && b.readUInt32BE(20) <= 4000 ? b : null;
}

/** `png` is the drawn signature of the document, as the data address it is kept in. One that cannot be read is left out: the document still opens. */
export async function makePdf(title: string, draw: (p: Page, picture: PDFImage | null) => void, png?: string | null): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  doc.setTitle(title, { showInWindowTitleBar: true }); doc.setCreator('BOOOK'); doc.setLanguage('en-CA');
  const ink = rgb(0.04, 0.04, 0.04), grey = rgb(0.36, 0.36, 0.36), line = rgb(0.85, 0.85, 0.85), gold = rgb(0.79, 0.66, 0.3);
  let page = doc.addPage([W, H]), y = H - M;
  const room = (h: number) => { if (y - h < M + FOOT) { page = doc.addPage([W, H]); y = H - M; } };
  const wrap = (v: string, size: number, max: number, f = font): string[] => clean(v).split('\n').flatMap((para) => {
    const out: string[] = []; let cur = '';
    for (const word of para.split(' ')) {
      let w = word;
      while (f.widthOfTextAtSize(w, size) > max) { let n = w.length; while (n > 1 && f.widthOfTextAtSize(w.slice(0, n), size) > max) n -= 1; if (cur) { out.push(cur); cur = ''; } out.push(w.slice(0, n)); w = w.slice(n); }
      const next = cur ? `${cur} ${w}` : w;
      if (f.widthOfTextAtSize(next, size) > max) { out.push(cur); cur = w; } else cur = next;
    }
    out.push(cur); return out;
  });
  // the first column reads from the left; money, counts and the last column line up on the right
  function row(cells: string[], widths: number[], f: typeof font) {
    const total = W - 2 * M, size = 9, parts = cells.map((c, i) => wrap(c, size, widths[i]! * total - 6, f)), h = Math.max(...parts.map((q) => q.length)) * (size + 3) + 6;
    room(h);
    parts.forEach((ls, i) => { const x = M + widths.slice(0, i).reduce((q, w) => q + w, 0) * total, right = i > 0 && (i === cells.length - 1 || /^-?\$|^\d+$|^(Nights|Stays|Revenue|Fee|Damage|Expenses)$/.test(cells[i]!));
      ls.forEach((l, k) => page.drawText(l, { x: right ? x + widths[i]! * total - f.widthOfTextAtSize(l, size) - (i === cells.length - 1 ? 0 : 6) : x, y: y - size - 2 - k * (size + 3), size, font: f, color: ink })); });
    y -= h; page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.4, color: line });
  }
  const p: Page = {
    text(v, o = {}) { const size = o.size ?? 10, f = o.b ? bold : font; for (const l of wrap(v, size, W - 2 * M - (o.indent ?? 0), f)) { room(size + 4); y -= size + 4; page.drawText(l, { x: M + (o.indent ?? 0), y, size, font: f, color: o.grey ? grey : ink }); } },
    h(v) { room(60); y -= 12; p.text(v, { size: 13, b: true }); y -= 4; },
    rule() { room(10); y -= 6; page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.7, color: line }); y -= 2; },
    image(img, maxW, maxH, keep) { const k = Math.min(maxW / img.width, maxH / img.height, 1), h = img.height * k; room(h + 8 + keep); y -= h + 8; page.drawImage(img, { x: M, y, width: img.width * k, height: h }); },
    gap(n = 8) { y -= n; },
    pair(a, b, o = {}) { row([a, b], [0.72, 0.28], o.b ? bold : font); },
    table(head, rows, widths) { row(head, widths, bold); for (const r of rows) row(r, widths, font); }
  };
  page.drawText('BOO', { x: M, y: y - 14, size: 18, font: bold, color: ink }); const w1 = bold.widthOfTextAtSize('BOO', 18), w2 = bold.widthOfTextAtSize('O', 18);
  page.drawText('O', { x: M + w1, y: y - 14, size: 18, font: bold, color: gold }); page.drawText('K', { x: M + w1 + w2, y: y - 14, size: 18, font: bold, color: ink });
  y -= 30;
  const bytes = pngBytes(png);
  draw(p, bytes ? await doc.embedPng(bytes).catch(() => null) : null);
  const pages = doc.getPages();
  pages.forEach((g, i) => { g.drawText(clean(THEME.legal), { x: M, y: 30, size: 8, font, color: grey }); const n = `Page ${i + 1} of ${pages.length}`; g.drawText(n, { x: W - M - font.widthOfTextAtSize(n, 8), y: 30, size: 8, font, color: grey }); });
  return doc.save();
}
export const fileHeaders = (name: string, type = 'application/pdf') => ({ 'content-type': type, 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex', 'content-disposition': `attachment; filename="${name.replace(/[^A-Za-z0-9._-]/g, '')}"` });
