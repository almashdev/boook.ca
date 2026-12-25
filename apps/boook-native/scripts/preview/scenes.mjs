// What stands behind a button: open groups, sheets, filled lists, found results. Each one is opened at every size, pictured and
// checked like a screen (lib.mjs, look). Usage: npm run preview:scenes -- --hold <file> [--size iphone,duo] [--only owner] [--dark] [--text 1.3]
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { build } from './build.mjs';
import { serve } from './server.mjs';
import { browser, fill, look, settle, whole, world } from './lib.mjs';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : (process.argv[i + 1] ?? '').startsWith('--') || i + 1 >= process.argv.length ? true : process.argv[i + 1]; };
const w = world(arg('hold')), out = arg('out', '/tmp/boook-preview/scenes'), bundle = '/tmp/boook-preview/app.js', only = arg('only');
mkdirSync(out, { recursive: true });
if (!arg('built')) await build(bundle);
fill(w);
const stay = `/account/stays/${w.hold.stay}`, place = `/book/${w.id.slug}`, prop = `/owner/properties/${w.id.property}`;
/** name, who, address, what to press or type first */
const SCENES = [
  ['book-filters', 'visitor', '/book', async (p) => p.tap(/^Filters and order/)],
  ['book-calendar', 'visitor', '/book', async (p) => p.tap(/^Check-in: /)],
  ['book-search-none', 'visitor', '/book', async (p) => { await p.tap('Search'); await p.type('Search places', 'zzz'); }],
  ['game-offer', 'visitor', '/book', async (p) => p.wait('game-offer')], ['game-start', 'visitor', '/play?game=wheel'], ['game-wheel', 'visitor', '/play?game=wheel', async (p) => p.tap('Play now')], ['game-cards', 'visitor', '/play?game=blackjack', async (p) => p.tap('Play now')],
  ['game-won', 'visitor', '/play?game=coin', async (p) => { await p.tap('Play now'); await p.tap('Heads'); await p.wait('game-won'); }],
  ['place-calendar', 'visitor', place, async (p) => p.tap('Next month')],
  ['place-taken', 'visitor', place, async (p) => { const [a, b] = w.sql(`select check_in, check_out from app.booking where listing_id = '${w.id.listing}' and check_out > current_date + 1 and status in ('confirmed', 'checked_in') order by check_in limit 1`).split('|'); if (a) { await p.day('', a < p.today ? p.today : a); await p.day('', b); } }],
  ['place-photos', 'visitor', place, async (p) => p.press(/^See .* large$/)],
  ['saved-many', 'guest', '/saved'],
  ['stay-guide', 'guest', stay, async (p) => p.press('Open the house guide')],
  ['stay-longer', 'guest', stay, async (p) => { const d = w.sql(`select check_out + 1 from app.booking where id = '${w.hold.booking}'`); await p.tap(/^Your new check-out day: /); await p.tap(new RegExp(new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }))); }],
  ['stay-agreement', 'guest', stay, async (p) => p.press('Read it')],
  ['account-menus', 'guest', '', async (p) => { await p.tap(/^Account(,|$)/); await p.tap('Places and extras'); }],
  ['owner-numbers', 'owner', '/owner', async (p) => p.tap('See the numbers')],
  ['owner-guide', 'owner', prop, async (p) => p.tap('Write or change the guide')],
  ['owner-date', 'owner', prop, async (p) => p.press(/^First night: /)],
  ['menu-open', 'admin', '', async (p) => { await p.tap(/^Menu(,|$)/); for (const g of ['Stays', 'My day, plans and files']) await p.press(g); }],
  ['menu-find', 'admin', '', async (p) => { await p.tap(/^Menu(,|$)/); await p.type('Find a page', 'pay'); }],
  ['menu-support', 'guest_support', '', async (p) => p.tap(/^Menu(,|$)/)], ['menu-crew', 'crew', '', async (p) => p.tap(/^Menu(,|$)/)],
  ['search-found', 'admin', `/staff/search?q=${encodeURIComponent('smoke')}`], ['search-none', 'admin', '/staff/search?q=zzzz'],
  ['crew-plan-14', 'operations', '/staff/crew-plan?days=14'], ['crew-plan-give', 'operations', '/staff/crew-plan?days=14', async (p) => p.press(/^Give/)],
  ['supplies-count', 'crew', '/staff/supplies', async (p) => p.press(/^Count/)], ['supplies-change', 'operations', '/staff/supplies', async (p) => p.press(/^Change/)],
  ['pricing-place', 'admin', `/staff/pricing?listing=${w.id.listing}`], ['pricing-all', 'sales', `/staff/pricing?listing=${w.id.listing}&drafts=1`],
  ['pricing-add', 'admin', `/staff/pricing?listing=${w.id.listing}`, async (p) => p.press(/^Add: Season/)],
  ['records-payments', 'finance', '/staff/records?kind=payments'], ['records-guests', 'admin', '/staff/records?kind=guests'],
  ['stay-ask', 'guest_support', `/staff/requests/${w.id.booking}`, async (p) => p.press('Approve')],
  ['house-guide-staff', 'operations', `/staff/house/${w.id.listing}`],
  ['settings-find', 'admin', '/admin/settings', async (p) => { await p.tap('Search'); await p.type(/Search/, 'deposit'); }],
  ['photo-edit', 'operations', `/staff/owners/listing/${w.id.property}`, async (p) => p.press(/^Edit photo/)]
];
const site = await serve({ bundle, target: w.hold.base }), b = await browser(site.base, () => w.sql('delete from app.rate_limit_hits'));
let bad = 0, n = 0;
for (const [name, who, url, run] of SCENES) {
  if (only && !String(only).split(',').some((x) => name.startsWith(x))) continue;
  const store = w.store(who);
  for (const size of String(arg('size', 'iphone')).split(',')) {
    const s = await b.open({ store, path: url, size, os: arg('os', 'ios'), dark: !!arg('dark'), text: Number(arg('text', 1)) }), page = s.page, faults = [];
    const seen = (l) => l.filter({ visible: true });
    const by = (x) => { const o = typeof x === 'string' ? { name: x, exact: true } : { name: x }; return seen(page.getByRole('button', o)).or(seen(page.getByRole('link', o))).or(seen(page.getByRole('tab', o))).or(seen(page.getByRole('radio', o))).first(); };
    const me = {
      today: new Date().toISOString().slice(0, 10),
      async tap(x) { await by(x).click({ timeout: 8000 }); await settle(page); },
      /** Presses it when it is there: a wide screen shows some of these open already. */
      async press(x) { await by(x).waitFor({ timeout: 4000 }).then(() => me.tap(x), () => console.log(`      (${name} ${size}: no "${x}")`)); },
      async wait(id) { await page.getByTestId(id).waitFor({ timeout: 25_000 }); },
      async type(l, v) { await seen(page.getByLabel(l)).first().fill(v); await settle(page); },
      async day(label, iso) {
        if (label) await me.tap(new RegExp(`^${label}: `)); const d = new Date(`${iso}T12:00:00Z`), f = (o) => d.toLocaleDateString('en-US', { timeZone: 'UTC', ...o }), title = f({ month: 'long', year: 'numeric' });
        for (let i = 0; i < 24 && !(await seen(page.getByText(title, { exact: true })).count()); i++) await me.tap('Next month');
        await me.tap(new RegExp(`^${f({ weekday: 'short' })}, ${f({ month: 'short' })} ${d.getUTCDate()}, ${d.getUTCFullYear()}(, taken)?$`));
      }
    };
    try { await run?.(me); } catch (e) { faults.push(`could not: ${e.message.split('\n')[0]}`); }
    faults.push(...s.faults, ...await page.evaluate(look)); await whole(page); faults.push(...await page.evaluate(look));
    await page.screenshot({ path: path.join(out, `${name}-${size}${arg('dark') ? '-dark' : ''}${arg('text') ? '-text' : ''}.png`) }); await s.close(); n++;
    const f = [...new Set(faults)]; if (f.length) bad++;
    console.log(`${f.length ? 'FAULT' : 'ok   '} ${name.padEnd(18)} ${size}${f.slice(0, 8).map((x) => `\n        ${x}`).join('')}`);
  }
}
await b.close(); site.close();
console.log(`${n} scenes, ${bad} with faults`);
process.exit(bad ? 1 : 0);
