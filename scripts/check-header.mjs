#!/usr/bin/env node
// The site header reads at the top of every kind of page: the logo, the menu button, the search and the saved link have at
// least 4.5:1 contrast with what is really behind them, at 375 and 1440, before any scroll. One page per layout, light and
// dark. (A white logo once sat on a clear bar over white pages.)
//   BASE_URL=http://localhost:3000 node scripts/check-header.mjs /,/book,/faq
import fs from 'node:fs';
import { chromium } from '@playwright/test';

if (!process.env.PLAYWRIGHT_BROWSERS_PATH && fs.existsSync('/opt/pw-browsers')) process.env.PLAYWRIGHT_BROWSERS_PATH = '/opt/pw-browsers';
const BASE = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, ''), URLS = (process.argv[2] ?? '/').split(',');

function measure() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
  const rgba = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3]));
  const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const bad = [], parts = [['logo', '[data-testid="site-logo"] span'], ['menu', '[data-testid="menu-button"], [data-testid="site-header"] nav a[href="/book"]'], ['search', '[data-testid="site-search"]'], ['saved', '[data-testid="site-header"] a[href="/saved"]']];
  for (const [name, sel] of parts) {
    const seen = [...document.querySelectorAll(sel)].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height && !e.closest('dialog'); });
    if (!seen.length) { bad.push(`${name}: not on the page`); continue; }
    for (const e of seen) {
      const r = e.getBoundingClientRect(); let back = [255, 255, 255];
      for (const u of document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2).reverse()) back = over(rgba(getComputedStyle(u).backgroundColor), back);
      const ink = over(rgba(getComputedStyle(e).color), back), [hi, lo] = [lum(ink), lum(back)].sort((a, b) => b - a), ratio = (hi + 0.05) / (lo + 0.05);
      if (ratio < 4.5) bad.push(`${name} "${(e.textContent || e.getAttribute('aria-label') || '').trim()}": ${ratio.toFixed(2)}:1`);
    }
  }
  return bad;
}
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), fails = [];
for (const width of [375, 1440]) {
  const page = await (await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: 'reduce' })).newPage();
  for (const u of URLS) { await page.goto(BASE + u, { waitUntil: 'load' }); for (const b of await page.evaluate(measure)) fails.push(`${u} at ${width}: ${b}`); }
}
await browser.close();
for (const f of fails) console.log(f);
console.log(`header contrast: ${URLS.length} pages at 2 sizes, ${fails.length} problems`);
process.exit(fails.length ? 1 : 0);
