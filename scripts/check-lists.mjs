#!/usr/bin/env node
// The tools above a staff list (platform REQ-112), at 375 and 1440: find, filter, Show more, and a sort that is there on the next visit.
//   BASE_URL=http://localhost:3000 CHECK_COOKIE="name=value" [SHOTS=/tmp/dir] node scripts/check-lists.mjs <page> <list id>   (a list of 65 rows or more, one named "List row no07")
import fs from 'node:fs';
import { chromium } from '@playwright/test';

if (!process.env.PLAYWRIGHT_BROWSERS_PATH && fs.existsSync('/opt/pw-browsers')) process.env.PLAYWRIGHT_BROWSERS_PATH = '/opt/pw-browsers';
const BASE = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, ''), cookie = process.env.CHECK_COOKIE ?? '', at = cookie.indexOf('='), [, , path, id] = process.argv;
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
let step = '';
const must = (ok, what) => { if (!ok) throw new Error(what); };
try {
  for (const width of [375, 1440]) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    await ctx.addCookies([{ name: cookie.slice(0, at), value: cookie.slice(at + 1), domain: new URL(BASE).hostname, path: '/', secure: true, httpOnly: true }]);
    const page = await ctx.newPage(), list = page.locator(`[data-list="${id}"]`), rows = list.locator('tbody > tr:visible'), t = (name) => list.getByTestId(name);
    step = `the list at ${width}`; await page.goto(BASE + path, { waitUntil: 'networkidle' });
    must(await rows.count() === 50, `50 rows first, not ${await rows.count()}`);
    must(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the page scrolls sideways');
    if (process.env.SHOTS) await list.screenshot({ path: `${process.env.SHOTS}/list-${width}.png` });
    step = `Show more at ${width}`; await t('list-more').click(); must(await rows.count() > 60, 'the rest did not come');
    step = `find at ${width}`; await t('list-find').fill('no07 row list'); must(await rows.count() === 1, 'one row was expected'); must(/^1 of /.test(await t('list-count').innerText()), 'the count is wrong');
    await t('list-clear').click(); must(await t('list-find').inputValue() === '', 'Show all did not clear the box');
    step = `filter at ${width}`; await t('list-filter').first().selectOption({ index: 1 }); const some = await rows.count();
    await page.reload({ waitUntil: 'networkidle' }); must(/ of /.test(await t('list-count').innerText()) && await rows.count() === Math.min(some, 60), 'the filter was not kept on this device'); await t('list-clear').click();
    step = `sort at ${width}`; const sort = width === 375 ? 'az' : 'oldest', saved = page.waitForResponse((r) => r.url().endsWith('/api/list-sort'));
    await t('list-sort').selectOption(sort); must((await saved).status() === 204, 'the sort was not saved'); const first = await rows.first().innerText();
    await page.reload({ waitUntil: 'networkidle' }); must(await t('list-sort').inputValue() === sort && await rows.first().innerText() === first, 'the sort was not there on the next visit');
    await ctx.close();
  }
  console.log('lists: found, filtered, sorted, remembered');
} catch (e) { console.log(`lists: failed at ${step}: ${e instanceof Error ? e.message.slice(0, 600) : e}`); process.exitCode = 1; }
await browser.close();
