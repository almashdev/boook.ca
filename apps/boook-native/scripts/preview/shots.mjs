// Store screenshots at the sizes the stores ask for, from the app itself: node scripts/preview/shots.mjs --hold <smoke hold file>.
// The list and the captions are in store/screenshots.json. Every name, place, price and person is made up test data, never a
// customer. The pictures of the places are the public domain (CC0) photos in public/examples. This changes the held demo
// database (names, photos, sample listings put away), which is thrown away after the run.
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './build.mjs';
import { serve } from './server.mjs';
import { browser, settle, world } from './lib.mjs';

const store = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../store'), list = JSON.parse(readFileSync(path.join(store, 'screenshots.json'), 'utf8'));
const w = world(process.argv[process.argv.indexOf('--hold') + 1]), bundle = '/tmp/boook-preview/app.js', i = w.id;
const VIEW = { 'iphone-6.9': [430, 932, 3, 'ios'], 'ipad-13': [1032, 1376, 2, 'ios'], 'iphone-duo-outer': [466, 678, 3, 'ios'], 'iphone-duo-inner': [669, 951, 3, 'ios'], 'android-phone': [360, 800, 3, 'android'], 'android-tablet': [800, 1280, 2, 'android'] };
const url = (p) => p.replace(/\{(\w+)\}/g, (_, k) => i[k] ?? '');
await build(bundle);
const q = (v) => `'${v.replaceAll("'", "''")}'`;
const name = (slug, title) => w.sql(`update app.listing set title = ${q(title)}, exact_address = '12 Sample Street, Unit 4, Toronto', access_code = '4821#', access_notes = 'Side door', images = '["/examples/room-2.webp","/examples/room-3.webp","/examples/room-4.webp"]'::jsonb where slug like ${q(slug)}`);
name('smoke-loft-one', 'Two bedroom loft, King West'); name('smoke-loft-two', 'Studio, King West'); name('smoke-loft-three', 'Garden suite, King West'); name('condo-in-toronto-%', 'Two bedroom condo, lake view');
// the order of the cards differs only by what they show
w.sql(`update app.listing set images = '["/examples/cabin-4.webp","/examples/room-4.webp"]'::jsonb where slug like 'condo-in-toronto-%'`);
w.sql(`update app.listing set status = 'draft' where is_sample`);
for (const [from, to] of [['Gina Guest', 'Jordan Lee'], ['Olga Owner', 'Olivia Tremblay']]) w.sql(`update app.customer set name = ${q(to)}, email = ${q(`${to.split(' ')[0].toLowerCase()}@example.test`)} where name = ${q(from)}`);
// words kept as they were written: the signed agreement and the statement's costs
w.sql(`set session_replication_role = replica; update app.signature set document = replace(replace(document, 'Smoke Loft One', 'Two bedroom loft, King West'), 'Gina Guest', 'Jordan Lee')`);
w.sql(`set session_replication_role = replica; update app.owner_statement set expenses = replace(expenses::text, 'Smoke Owner Condo', 'Two bedroom condo, lake view')::jsonb`);
w.sql(`update app.review set status = 'hidden', hidden_reason = 'store pictures' where status = 'published'`);
// the offer of the stay that is signed, paid and still ahead: never one whose dates have passed
i.offer = w.sql(`select o.token from app.offer o join app.booking b on b.id = o.booking_id where b.status = 'confirmed' order by o.sent_at desc limit 1`);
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
} finally { await b.close(); site.close(); }
