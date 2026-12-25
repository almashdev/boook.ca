// Opens every screen of parity.json as each kind of person, takes a picture of each and fails on what a person would see
// as broken. Usage: node walk.mjs --hold <smoke hold file> [--out dir] [--who guest,admin] [--size iphone,ipad] [--path /owner] [--dark] [--os android] [--text 1.3]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './build.mjs';
import { serve } from './server.mjs';
import { allowed, matchPage } from '../../../../src/server/mobile/staff/access.ts';
import { browser, fill, look, PEOPLE, whole, world } from './lib.mjs';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : (process.argv[i + 1] ?? '').startsWith('--') || i + 1 >= process.argv.length ? true : process.argv[i + 1]; };
const here = path.dirname(fileURLToPath(import.meta.url)), out = arg('out', '/tmp/boook-preview/walk');
const w = world(arg('hold')), i = w.id, bundle = '/tmp/boook-preview/app.js';
fill(w);
if (!arg('built')) await build(bundle);
const parity = Object.keys(JSON.parse(readFileSync(path.join(here, '../../parity.json'), 'utf8')));
/** A real address for a route with a blank in it; null when the seed has none. */
const FILL = {
  '/account/stays/[number]/guide': i.stay && `/account/stays/${i.stay}/guide`, '/staff/house/[id]': `/staff/house/${i.listing}`, '/owner/properties/[id]/guide': `/owner/properties/${i.property}/guide`, '/account/house/[id]': `/account/house/${i.listing}`, '/account/stays/[number]': i.stay && `/account/stays/${i.stay}`, '/admin/listings/[id]': `/admin/listings/${i.listing}`, '/book/[slug]': `/book/${i.slug}`, '/boats/[...slug]': null, '/car-models/[...slug]': null, '/cars/[...slug]': null, '/chauffeur/[...slug]': null,
  '/my-request/[token]': i.request && `/my-request/${i.request}`, '/offer/[token]': i.offer && `/offer/${i.offer}`, '/owner/agreements/[token]': i.agreement && `/owner/agreements/${i.agreement}`, '/owner/properties/[id]': `/owner/properties/${i.property}`, '/owner/properties/[id]/sign': `/owner/properties/${i.property}/sign`,
  '/owner/statements/[id]': i.statement && `/owner/statements/${i.statement}`, '/pay/card/[id]': i.payment && `/pay/card/${i.payment}`, '/pay/test/[id]': i.payment && `/pay/test/${i.payment}`, '/staff/checkins/[id]': i.visit && `/staff/checkins/${i.visit}`, '/staff/requests/[id]': `/staff/requests/${i.booking}`, '/staff/inbox/[id]': `/staff/inbox/${i.thread}`,
  '/staff/issues/[id]': `/staff/issues/${i.issue}`, '/staff/leads/[id]': `/staff/leads/${i.lead}`, '/staff/owners/[id]': `/staff/owners/${i.owner}`, '/staff/owners/listing/[id]': `/staff/owners/listing/${i.property}`, '/staff/statements/[id]': i.statement && `/staff/statements/${i.statement}`, '/staff/turnovers/[id]': `/staff/turnovers/${i.turnover}`,
  '/rentals/[type]/[place]': '/rentals/condo/toronto', '/rentals/[type]/monthly/[place]': '/rentals/condo/monthly/toronto', '/in/[...slug]': '/in/toronto', '/for/[...slug]': null, '/compare/[...slug]': null, '/guide': '/guide',  '/staff/academy/[slug]': null, ...JSON.parse(readFileSync(path.join(here, 'examples.json'), 'utf8'))
};
const WHO = (p) => p.startsWith('/admin') || p === '/break-glass' ? ['admin'] : p.startsWith('/staff') ? ['admin', 'sales', 'guest_support', 'operations', 'finance', 'crew'].filter((r) => ((m) => m && allowed(m.rule, r))(matchPage(p.replace('[id]', 'x').replace('[slug]', 'x')))) : p.startsWith('/owner/') || p === '/owner' ? ['owner'] : p.startsWith('/investor') ? ['investor'] : p.startsWith('/partners/portal') ? ['partner'] : p.startsWith('/account') || p.startsWith('/my-request') || p.startsWith('/offer') || p.startsWith('/pay/') ? ['guest'] : ['visitor'];
const people = String(arg('who', PEOPLE.join(','))).split(','), sizes = String(arg('size', 'iphone')).split(','), only = arg('path');
mkdirSync(out, { recursive: true });
const site = await serve({ bundle, target: w.hold.base }), b = await browser(site.base, () => w.sql('delete from app.rate_limit_hits')), rows = [];
for (const who of people) {
  const store = w.store(who), pk = store['boook.partner'] && JSON.parse(store['boook.partner']);
  if (pk) FILL['/partners/portal/[id]/[key]'] = `/partners/portal/${pk.id}/${pk.key}`;
  FILL['/staff/academy/[slug]'] = `/staff/academy/${who === 'crew' ? 'crew-basics' : 'portal-basics'}`;
  // "tabs" is the app as it opens from its icon
  const list = parity.filter((p) => WHO(p).includes(who)).map((p) => ({ route: p, url: p in FILL ? FILL[p] || null : p })).concat(only && only !== 'tabs' ? [] : [{ route: 'tabs', url: '' }]);
  for (const { route, url } of list) {
    if (only && !String(only).split(',').includes(route)) continue;
    if (url === null || /undefined|null|\[/.test(url)) { rows.push({ who, route, state: 'no example' }); continue; }
    for (const size of sizes) {
      const s = await b.open({ store, path: url, size, os: arg('os', 'ios'), dark: !!arg('dark'), text: Number(arg('text', 1)) }), name = `${who}-${route.replace(/[^a-z0-9]+/gi, '_')}-${size}${arg('dark') ? '-dark' : ''}${arg('text') ? '-text' : ''}.png`;
      const faults = [...new Set([...s.faults, ...await s.page.evaluate(look)])];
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
