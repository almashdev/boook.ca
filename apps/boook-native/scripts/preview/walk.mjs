// Opens every screen of parity.json as each kind of person, takes a picture of each and fails on what a person would see
// as broken. Usage: node walk.mjs --hold <smoke hold file> [--out dir] [--who guest,admin] [--size iphone,ipad] [--path /owner] [--dark] [--os android] [--text 1.3]
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { build } from './build.mjs';
import { serve } from './server.mjs';
import { browser, fill, look, PEOPLE, whole, world } from './lib.mjs';
import { screensOf, tabsOf } from './screens.mjs';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : (process.argv[i + 1] ?? '').startsWith('--') || i + 1 >= process.argv.length ? true : process.argv[i + 1]; };
const out = arg('out', '/tmp/boook-preview/walk');
const w = world(arg('hold')), bundle = '/tmp/boook-preview/app.js';
fill(w);
if (!arg('built')) await build(bundle);
const people = String(arg('who', PEOPLE.join(','))).split(','), sizes = String(arg('size', 'iphone')).split(','), only = arg('path');
mkdirSync(out, { recursive: true });
const site = await serve({ bundle, target: w.hold.base }), b = await browser(site.base, () => w.sql('delete from app.rate_limit_hits')), rows = [];
for (const who of people) {
  const store = w.store(who);
  // "tabs" is the app as it opens from its icon
  const list = screensOf(w, who, store).concat(only && only !== 'tabs' ? [] : [{ route: 'tabs', url: '' }]);
  for (const { route, url } of list) {
    if (only && !String(only).split(',').includes(route)) continue;
    if (url === null) { rows.push({ who, route, state: 'no example' }); continue; }
    for (const size of sizes) {
      const s = await b.open({ store, path: url, size, os: arg('os', 'ios'), dark: !!arg('dark'), text: Number(arg('text', 1)) }), name = `${who}-${route.replace(/[^a-z0-9]+/gi, '_')}-${size}${arg('dark') ? '-dark' : ''}${arg('text') ? '-text' : ''}.png`;
      const faults = [...new Set([...s.faults, ...await s.page.evaluate(look)])];
      if (route === 'tabs') { const n = await s.page.locator('[aria-label*=", tab, "]').count(); if (n !== tabsOf(who).length) faults.push(`${n} tabs, screens.mjs names ${tabsOf(who).length}`); }
      const text = (await s.page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 110);
      await whole(s.page); for (const f of await s.page.evaluate(look)) if (!faults.includes(f)) faults.push(f); await s.page.screenshot({ path: path.join(out, name) }); await s.close();
      rows.push({ who, route, size, faults, text, picture: name });
      console.log(`${faults.length ? 'FAULT' : 'ok   '} ${who.padEnd(13)} ${size.padEnd(9)} ${route}${faults.length ? '\n        ' + faults.slice(0, 8).join('\n        ') : ''}`);
    }
  }
}
await b.close(); site.close();
writeFileSync(path.join(out, 'result.json'), JSON.stringify(rows, null, 1));
const bad = rows.filter((r) => r.faults?.length);
console.log(`${rows.length} opened, ${bad.length} with faults, ${rows.filter((r) => r.state).length} without an example: ${rows.filter((r) => r.state).map((r) => r.route).join(' ')}`);
process.exit(bad.length ? 1 : 0);
