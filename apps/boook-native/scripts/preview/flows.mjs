// Does each person's real work through the app's own screens and checks the database after it. Usage in README.md.
// Everything it makes is test data in a local seeded database; run it on a fresh one (it books dates).
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { build } from './build.mjs';
import { serve } from './server.mjs';
import { browser, settle, whole, world } from './lib.mjs';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const out = arg('out', '/tmp/boook-preview/flows'), only = arg('only'), bundle = '/tmp/boook-preview/app.js';
const w = world(arg('hold')), sql = w.sql;
mkdirSync(out, { recursive: true });
await build(bundle);
const site = await serve({ bundle, target: w.hold.base }), b = await browser(site.base, () => sql('delete from app.rate_limit_hits'));
const results = [];

/** A person at a screen: tap by name, type by label, read. Every step waits for the app to settle. */
async function at(who, link, store = w.store(who)) {
  const s = await b.open({ store, path: link }); const p = s.page;
  const seen = (l) => l.filter({ visible: true });
  const me = {
    page: p, faults: s.faults,
    async tap(name, o = {}) {
      const by = typeof name === 'string' ? { name, exact: o.exact ?? true } : { name };
      let l = seen(p.getByRole('button', by)).or(seen(p.getByRole('link', by))).or(seen(p.getByRole('tab', by)));
      await l.first().waitFor({ timeout: 8000 }).catch(() => { throw new Error(`no button "${name}" on: ${''}`); });
      await l.nth(o.nth ?? 0).click(); await settle(p); return me;
    },
    async last(name) { const l = seen(p.getByRole('button', { name, exact: true })); await l.first().waitFor({ timeout: 8000 }); await l.last().click(); await settle(p); return me; },
    /** The first button of this name after some words: several parts of a page have the same photo buttons. */
    async after(words, name) { const l = seen(p.getByText(words)).first().locator(`xpath=following::*[@role="button"][normalize-space(.)="${name}"][1]`); await l.waitFor({ timeout: 8000 }).catch(() => { throw new Error(`no button "${name}" after "${words}"`); }); await l.click(); await settle(p); return me; },
    async type(label, value, nth = 0) { const l = seen(p.getByLabel(label, { exact: true })); await l.first().waitFor({ timeout: 8000 }).catch(() => { throw new Error(`no field "${label}"`); }); await l.nth(nth).fill(String(value)); return me; },
    async tick(name) { await seen(p.getByRole('checkbox', { name })).first().click(); return me; },
    /** A day in a date field (its label), or in the calendar on the page (no label). */
    async day(label, iso) {
      if (label) await me.tap(new RegExp(`^${label}: `));
      const d = new Date(`${iso}T12:00:00Z`), f = (o) => d.toLocaleDateString('en-US', { timeZone: 'UTC', ...o }), title = f({ month: 'long', year: 'numeric' }), name = `${f({ weekday: 'short' })}, ${f({ month: 'short' })} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
      for (let i = 0; i < 24 && !(await seen(p.getByText(title, { exact: true })).count()); i++) await me.tap('Next month');
      return me.tap(name);
    },
    async sees(words) { await seen(p.getByText(words)).first().waitFor({ timeout: 10_000 }).catch(async () => { throw new Error(`does not say "${words}". It says: ${(await p.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(-700)}`); }); return me; },
    async sign() { const box = await seen(p.getByLabel(/signature|sign here/i)).first(); await box.scrollIntoViewIfNeeded(); const r = await box.boundingBox(); await p.mouse.move(r.x + 20, r.y + 60); await p.mouse.down(); for (let i = 1; i < 12; i++) await p.mouse.move(r.x + 20 + i * 14, r.y + 60 + (i % 2 ? -22 : 18)); await p.mouse.up(); return me; },
    /** A link the phone hands to the app while it is open. */
    async link(url) { await p.evaluate((u) => dispatchEvent(new CustomEvent('app-url', { detail: u })), url); await settle(p); return me; },
    go: (path) => me.link(`https://boook.ca${path}`),
    async shot(name) { const back = await whole(p); await p.screenshot({ path: path.join(out, `${name}.png`) }); await back(); return me; },
    async yes(button) { const x = p.locator('#alert button', { hasText: button }); await x.first().waitFor({ timeout: 5000 }); await x.first().click(); await settle(p); return me; },
    close: s.close
  };
  return me;
}
const eq = (what, got, want) => { if (String(got) !== String(want)) throw new Error(`${what}: ${got}, not ${want}`); };
const FLOWS = {};
const flow = (name, run) => { FLOWS[name] = run; };
const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });
const ctx = {};
export { at, eq, flow, FLOWS, day, ctx, sql, w };

for (const part of ['guest', 'owner', 'staff', 'signin', 'games']) (await import(`./flows-${part}.mjs`)).default({ at, eq, flow, day, ctx, sql, w });
for (const [name, run] of Object.entries(FLOWS)) {
  if (only && !only.split(',').some((x) => name.startsWith(x))) continue;
  const people = []; const start = Date.now();
  try {
    await run(async (...a) => { const p = await at(...a); people.push(p); return p; });
    // a refused form is a step of some flows: what it says is checked there
    const faults = [...new Set(people.flatMap((p) => p.faults))].filter((f) => !/^4(00|22) POST/.test(f));
    results.push([name, !faults.length]); console.log(`${faults.length ? 'FAULT' : 'ok   '} ${name} (${Math.round((Date.now() - start) / 1000)} s)${faults.map((f) => `\n        ${f}`).join('')}`);
  } catch (e) {
    results.push([name, false]); console.log(`FAIL  ${name}: ${e.message.split('\n')[0].slice(0, 900)}`);
    const p = people.at(-1); if (p) { await p.page.screenshot({ path: path.join(out, `fail-${name.replace(/\W+/g, '-')}.png`) }); for (const f of p.faults) console.log(`        ${f}`); }
  }
  for (const p of people) await p.close();
}
await b.close(); site.close();
console.log(`${results.filter((r) => r[1]).length} of ${results.length} done`);
process.exit(results.every((r) => r[1]) ? 0 : 1);
