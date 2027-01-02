// Plain captures for the store pictures, from the app itself: node scripts/preview/shots.mjs --hold <smoke hold file>. They go to
// /tmp/boook-captures; the kit's native-store-frame.mjs puts them under their captions at the stores' sizes (README.md).
// The list and the captions are in store/screenshots.json. Every name, place, price and person is made up test data, never a
// customer. The pictures of the places are the public domain (CC0) photos in public/examples. This changes the held demo
// database (names, photos, sample listings put away), which is thrown away after the run.
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './build.mjs';
import { serve } from './server.mjs';
import { browser, fill, settle, world } from './lib.mjs';

const store = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../store'), list = JSON.parse(readFileSync(path.join(store, 'screenshots.json'), 'utf8'));
const out = path.join(tmpdir(), 'boook-captures');
const w = world(process.argv[process.argv.indexOf('--hold') + 1]), bundle = '/tmp/boook-preview/app.js', i = w.id;
// width, height and scale of the screen played; the side bar of an opened or closed iPhone Duo is where its clock stands
const VIEW = { 'iphone-6.9': [440, 956, 3, 'ios'], 'ipad-13': [1032, 1376, 2, 'ios'], 'iphone-duo-outer': [466, 678, 3, 'ios', 'side'], 'iphone-duo-inner': [951, 669, 3, 'ios', 'side'], 'android-phone': [360, 640, 3, 'android'], 'android-tablet': [800, 1280, 2, 'android'] };
/** The status bar a phone draws over the app: the clock reads 9:41 and the battery is full. */
const statusBar = (page, os, height, side) => page.evaluate(([os, height, side]) => {
  const bar = document.createElement('div'), tall = os === 'android' ? 28 : height >= 900 ? 54 : 24, small = tall < 40;
  bar.style.cssText = `position:fixed;z-index:9999;pointer-events:none;display:flex;align-items:center;font:600 ${small ? 13 : 17}px Inter,Arial,sans-serif;color:#0A0A0A;` + (side ? 'top:12px;right:0;width:84px;height:24px;justify-content:center' : `top:0;left:0;right:0;height:${tall}px;justify-content:space-between;padding:0 ${small ? 16 : 34}px`);
  const battery = '<svg width="26" height="12"><rect x="0.5" y="0.5" width="22" height="11" rx="3" fill="none" stroke="#0A0A0A"/><rect x="2" y="2" width="19" height="8" rx="1.5" fill="#0A0A0A"/><rect x="24" y="4" width="2" height="4" fill="#0A0A0A"/></svg>';
  bar.innerHTML = side ? '<span>9:41</span>' : `<span>9:41</span>${battery}`;
  document.body.append(bar);
}, [os, height, side]);
const url = (p) => p.replace(/\{(\w+)\}/g, (_, k) => i[k] ?? '');
await build(bundle);
fill(w); // the two local businesses of the demo: the boat one is shown, with its own words, price and photo
i.boat = w.sql(`select slug from app.supply_business where source_id = 'demo-dock'`);
const boat = `(select id from app.supply_business where source_id = 'demo-dock')`;
w.sql(`update app.supply_business set about = 'A family dock on the Toronto waterfront. Pontoon boats by the day, with life jackets for everyone on board.', offers = '{pontoon,kayak}' where id = ${boat}`);
w.sql(`update app.supply_item set title = 'Pontoon boat', description = 'Room for eight, with a canopy and a swim ladder.', capacity = 8, price_cents = 42000, price_unit = 'day', price_seen_at = now() where business_id = ${boat}`);
w.sql(`insert into app.supply_photo (item_id, storage_key, content_type, bytes, sort) select id, 'store-pictures/boat', 'image/webp', 1000, 0 from app.supply_item i where business_id = ${boat} and not exists (select from app.supply_photo p where p.item_id = i.id)`);
const q = (v) => `'${v.replaceAll("'", "''")}'`;
// each stay has its own photo first, so no two pictures show the same room
const name = (slug, title, photos) => w.sql(`update app.listing set title = ${q(title)}, exact_address = '12 Sample Street, Unit 4, Toronto', access_code = '4821#', access_notes = 'Side door', images = '${JSON.stringify(photos.map((p) => `/examples/${p}.webp`))}'::jsonb where slug like ${q(slug)}`);
name('smoke-loft-one', 'Two bedroom loft, King West', ['room-6', 'room-1']); name('smoke-loft-two', 'Corner loft, King West', ['room-1', 'room-4']); name('smoke-loft-three', 'Garden suite, King West', ['hostel-1', 'room-3']); name('condo-in-toronto-%', 'Two bedroom condo, lake view', ['room-3', 'room-2']);
i.other = 'smoke-loft-two';
// the owner's calendar: the loft with a guest stay ahead, and a few nights closed
i.calendar = w.sql(`update app.listing set owner_id = (select id from app.owner limit 1) where slug = 'smoke-loft-one' returning id`).split('\n')[0];
w.sql(`insert into app.calendar_block (listing_id, start_date, end_date, reason) select '${i.calendar}', date_trunc('month', now())::date + 21, date_trunc('month', now())::date + 24, 'Family visit' where not exists (select from app.calendar_block where listing_id = '${i.calendar}')`);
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
  for (const [device, [width, height, scale, os, side]] of Object.entries(VIEW)) {
    const dir = path.join(out, device); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
    for (const [n, s] of list.shots.entries()) {
      const p = await b.open({ store: w.store(s.who), path: url(s.path), size: [width, height], os, scale });
      // the made-up business's own photo: no file store runs here, so the picture is answered with a public domain one
      if (s.screen === 'Boats') { await p.page.route('**/api/supply-photo/**', (r) => r.fulfill({ path: path.join(store, '../../../public/examples/charter-2.webp'), contentType: 'image/webp' })); await p.page.reload(); await settle(p.page); }
      if (s.to) { await p.page.getByText(s.to, { exact: true }).filter({ visible: true }).first().evaluate((e) => e.scrollIntoView({ block: 'start' })); await settle(p.page); }
      await statusBar(p.page, os, height, side === 'side');
      await p.page.screenshot({ path: path.join(dir, `${String(n + 1).padStart(2, '0')}.png`) });
      if (p.faults.length) console.log(device, s.screen, p.faults);
      await p.close();
    }
    console.log(`${device}: ${list.shots.length} captures, ${width * scale} x ${height * scale}`);
  }
} finally { await b.close(); site.close(); }
