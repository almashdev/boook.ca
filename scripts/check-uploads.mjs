#!/usr/bin/env node
// Photos sent behind the person, on a phone (REQ-112): several are picked at once for a check-in visit, the visit is finished and
// the person moves on while they are still being sent; the visit is saved with every photo.
//   BASE_URL=http://localhost:3000 CHECK_COOKIE="name=value" [SHOTS=/tmp/dir] node scripts/check-uploads.mjs <visit id>
import fs from 'node:fs';
import { chromium } from '@playwright/test';

if (!process.env.PLAYWRIGHT_BROWSERS_PATH && fs.existsSync('/opt/pw-browsers')) process.env.PLAYWRIGHT_BROWSERS_PATH = '/opt/pw-browsers';
const BASE = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, ''), cookie = process.env.CHECK_COOKIE ?? '', at = cookie.indexOf('='), PAGE = `/staff/checkins/${process.argv[2]}`, MANY = 5;
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
let step = 'opening the visit';
try {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 800 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  await ctx.addCookies([{ name: cookie.slice(0, at), value: cookie.slice(at + 1), domain: new URL(BASE).hostname, path: '/', secure: true, httpOnly: true }]);
  const page = await ctx.newPage(), shot = async (name) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
  // a weak signal: every photo takes a while
  await page.route('**/api/staff/checkin-photo', async (r) => { await new Promise((go) => setTimeout(go, 2500)); await r.continue(); });
  await page.goto(BASE + PAGE, { waitUntil: 'networkidle' });
  step = 'picking several photos from the roll';
  const roll = page.getByTestId('visit-photos-input'), photo = fs.readFileSync(new URL('../public/examples/cabin-2.jpg', import.meta.url));
  if (await roll.getAttribute('capture') !== null || await roll.getAttribute('multiple') === null) throw new Error('the picker must open the roll and take many');
  await roll.setInputFiles(Array.from({ length: MANY }, (_, i) => ({ name: `room-${i + 1}.jpg`, mimeType: 'image/jpeg', buffer: photo })));
  await page.getByTestId('visit-photos').locator('li').nth(MANY - 1).waitFor();
  await page.getByTestId('visit-photos').scrollIntoViewIfNeeded(); await page.waitForTimeout(400); await shot('picked');
  step = 'finishing while they are still being sent';
  for (const r of await page.locator('input[type=radio][value=yes]').all()) await r.check();
  await page.getByRole('button', { name: 'The visit is done' }).click();
  await page.waitForURL(`${BASE}/staff/checkins`);
  await page.getByText(/saves when its photos arrive/).waitFor(); await shot('moved-on');
  step = 'opening another page meanwhile';
  await page.locator('.pn__bar a').first().click(); await page.waitForURL((u) => !u.pathname.startsWith('/staff/checkins'));
  await page.getByText(/saves when its photos arrive/).waitFor(); await shot('another-page');
  await page.locator('.akup-tray').waitFor({ state: 'detached', timeout: 60_000 });
  step = 'finding the visit done with its photos';
  await page.goto(BASE + PAGE, { waitUntil: 'load' });
  await page.getByText(/^Finished /).first().waitFor({ timeout: 10_000 }); await shot('done');
  console.log('uploads: picked, moved on, saved');
} catch (e) { console.log(`uploads: failed at ${step}: ${e instanceof Error ? e.message.slice(0, 600) : e}`); process.exitCode = 1; }
await browser.close();
