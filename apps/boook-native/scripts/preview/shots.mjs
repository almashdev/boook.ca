// Store screenshots at the sizes the stores ask for, from the app itself: node scripts/preview/shots.mjs --hold <smoke hold file>.
// The list and the captions are in store/screenshots.json. The place, the guest and the owner are the local test data, never
// a customer. The test place gets a plain name while the pictures are taken and its own name back after,
// and the reviews written by the tests are out of the picture: a store picture never shows a review nobody wrote.
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './build.mjs';
import { serve } from './server.mjs';
import { browser, settle, world } from './lib.mjs';

const store = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../store'), list = JSON.parse(readFileSync(path.join(store, 'screenshots.json'), 'utf8'));
const w = world(process.argv[process.argv.indexOf('--hold') + 1]), bundle = '/tmp/boook-preview/app.js', i = w.id;
const VIEW = { 'iphone-6.9': [430, 932, 3, 'ios'], 'ipad-13': [1032, 1376, 2, 'ios'], 'android-phone': [360, 800, 3, 'android'] };
const url = (p) => p.replace(/\{(\w+)\}/g, (_, k) => i[k] ?? '');
await build(bundle);
const was = w.sql(`select title from app.listing where id = '${i.listing}'`), title = (t) => w.sql(`update app.listing set title = '${t.replaceAll("'", "''")}' where id = '${i.listing}'`);
const reviews = (show) => w.sql(show ? `update app.review set status = 'published', hidden_reason = null where hidden_reason = 'store pictures'` : `update app.review set status = 'hidden', hidden_reason = 'store pictures' where status = 'published' and listing_id = '${i.listing}'`);
title('Two bedroom loft, King West'); reviews(false);
const site = await serve({ bundle, target: w.hold.base }), b = await browser(site.base, () => w.sql('delete from app.rate_limit_hits'));
try {
  for (const [device, [width, height, scale, os]] of Object.entries(VIEW)) {
    const dir = path.join(store, 'screenshots', device); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
    for (const [n, s] of list.shots.entries()) {
      const p = await b.open({ store: w.store(s.who), path: url(s.path), size: [width, height], os, scale });
      if (s.to) { await p.page.getByText(s.to, { exact: true }).filter({ visible: true }).first().evaluate((e) => e.scrollIntoView({ block: 'start' })); await settle(p.page); }
      await p.page.screenshot({ path: path.join(dir, `${String(n + 1).padStart(2, '0')}.png`) });
      if (p.faults.length) console.log(device, s.screen, p.faults);
      await p.close();
    }
    console.log(`${device}: ${list.shots.length} pictures, ${width * scale} x ${height * scale}`);
  }
} finally { title(was); reviews(true); await b.close(); site.close(); }
