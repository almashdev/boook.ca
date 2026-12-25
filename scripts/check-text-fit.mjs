#!/usr/bin/env node
// Opens pages in a browser and fails when text lies over text, is cut off, is smaller than 12 px or runs off the side (text-fit.mjs).
// Usage: BASE_URL=http://localhost:3000 [CHECK_COOKIE="name=value"] node scripts/check-text-fit.mjs /,/book [375,1440]
import fs from 'node:fs';
import { chromium } from '@playwright/test';
import { textFit } from './text-fit.mjs';

if (!process.env.PLAYWRIGHT_BROWSERS_PATH && fs.existsSync('/opt/pw-browsers')) process.env.PLAYWRIGHT_BROWSERS_PATH = '/opt/pw-browsers';
const BASE = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const pages = (process.argv[2] ?? '/').split(','), widths = (process.argv[3] ?? '375,1440').split(',').map(Number);
const cookie = process.env.CHECK_COOKIE;
const fails = [];
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
for (const width of widths) {
  const ctx = await browser.newContext({ viewport: { width, height: 812 }, reducedMotion: 'reduce' });
  // only this site answers: a photo or script from elsewhere never slows or fails the check
  await ctx.route((u) => u.origin !== new URL(BASE).origin && u.protocol.startsWith('http'), (r) => r.abort());
  if (cookie) { const at = cookie.indexOf('='), name = cookie.slice(0, at); await ctx.addCookies([{ name, value: cookie.slice(at + 1), domain: new URL(BASE).hostname, path: '/', secure: name.startsWith('__Host'), httpOnly: true }]); }
  for (const path of pages) {
    const page = await ctx.newPage();
    const r = await page.goto(BASE + path, { waitUntil: 'load', timeout: 60000 }).catch(() => null);
    if (!r || r.status() >= 400) fails.push(`${path} at ${width}: answered ${r ? r.status() : 'nothing'}`);
    else { await page.waitForTimeout(300); for (const f of (await page.evaluate(textFit)).slice(0, 5)) fails.push(`${path} at ${width}: ${f}`); }
    await page.close();
  }
  await ctx.close();
}
await browser.close();
console.log(`check-text-fit: ${pages.length} pages at ${widths.join(', ')}, ${fails.length} problem(s)`);
for (const f of fails) console.log(`  ${f}`);
process.exit(fails.length ? 1 : 0);
