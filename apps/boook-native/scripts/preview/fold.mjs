// Folds and opens an iPhone Duo while a screen is in use: the screen, the typed words, the open sheet and the place on the
// page must stay. Usage: npm run preview:fold -- --hold <smoke hold file> [--built]
import { build } from './build.mjs';
import { serve } from './server.mjs';
import { browser, fill, settle, SIZES, world } from './lib.mjs';

const w = world(process.argv[process.argv.indexOf('--hold') + 1]), bundle = '/tmp/boook-preview/app.js';
if (!process.argv.includes('--built')) await build(bundle);
fill(w);
const site = await serve({ bundle, target: w.hold.base }), b = await browser(site.base, () => w.sql('delete from app.rate_limit_hits'));
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'ok   ' : 'FAULT'} ${name}${ok ? '' : `  (${detail})`}`); };
const seen = (l) => l.filter({ visible: true }).first();
const to = async (page, size) => { const [width, height] = SIZES[size]; await page.setViewportSize({ width, height }); await settle(page); };
/** Words near the top of the page's own scroller that stand on it once, each with how far down the window they are. */
const place = (page, words) => page.evaluate((want) => {
  const all = [...document.querySelectorAll('#root *')].filter((x) => x.checkVisibility() && [...x.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 7)), n = {};
  for (const x of all) n[x.textContent] = (n[x.textContent] ?? 0) + 1;
  return all.filter((x) => n[x.textContent] === 1).map((x) => [x.textContent, x.getBoundingClientRect().top]).filter(([t, y]) => (want ? t === want : y > 60 && y < innerHeight - 120)).slice(0, 1)[0] ?? null;
}, words);
const scroll = async (page, share) => { await page.evaluate((s) => { const e = [...document.querySelectorAll('*')].filter((x) => x.checkVisibility() && /auto|scroll/.test(getComputedStyle(x).overflowY) && x.scrollHeight > x.clientHeight + 50).sort((x, y) => y.scrollHeight - x.scrollHeight)[0]; e.scrollTop = e.scrollHeight * s; }, share); await settle(page); };

/** Types in the first text field of a screen, or the one with this label, then folds, opens, turns and folds again. */
async function typed(name, who, path, label, before) {
  const s = await b.open({ store: w.store(who), path, size: 'duo' });
  try {
    await before?.(s.page);
    const f = label ? seen(s.page.getByLabel(label)) : seen(s.page.locator('input:not([type=checkbox]), textarea'));
    await f.fill('41');
    for (const size of ['duoland', 'duoopen', 'duobeside', 'duo']) { await to(s.page, size); check(`${name}: words stay at ${size}`, await f.inputValue({ timeout: 3000 }).catch(() => 'gone') === '41', 'the field is empty or gone'); }
  } catch (e) { check(name, false, e.message.split('\n')[0]); }
  if (s.faults.length) check(`${name}: no error`, false, s.faults.join(' | '));
  await s.close();
}
await typed('home search box', 'visitor', '', /^Guests/);
await typed('request form', 'visitor', `/book/${w.id.slug}`, /name/i);
await typed('owner property form', 'owner', `/owner/properties/${w.id.property}`);
await typed('staff request page', 'guest_support', `/staff/requests/${w.id.booking}`);
await typed('admin taxes', 'admin', '/admin/taxes');
await typed('admin settings', 'admin', '/admin/settings', null, async (p) => { const e = seen(p.getByRole('button', { name: /^(Change|Edit)/ })); if (await e.count()) { await e.click(); await settle(p); } });

// an open sheet stays open, with what was chosen in it
{ const s = await b.open({ store: w.store('visitor'), path: '/book', size: 'duo' }), p = s.page;
  await seen(p.getByRole('button', { name: /^Filters and order/ })).click(); await settle(p); await seen(p.getByLabel('Lowest', { exact: true })).fill('90');
  for (const size of ['duoland', 'duo']) { await to(p, size); check(`filters sheet: open and filled at ${size}`, await seen(p.getByLabel('Lowest', { exact: true })).inputValue({ timeout: 3000 }).catch(() => 'gone') === '90'); }
  await s.close(); }
// the place on the page stays
for (const [who, path] of [['visitor', '/faq'], ['visitor', `/book/${w.id.slug}`], ['visitor', '/book'], ['admin', '/admin/settings'], ['admin', '/admin/listings'], ['admin', '/staff/guide'], ['owner', `/owner/properties/${w.id.property}`]]) {
  const s = await b.open({ store: w.store(who), path, size: 'duo' });
  for (let i = 0; i < 4; i++) await scroll(s.page, 0.5); // a long list learns its length as it goes
  const at = await place(s.page), high = SIZES.duo[1];
  for (const size of ['duoland', 'duo']) { await to(s.page, size); const now = at && await place(s.page, at[0]); check(`${path.split('/').slice(0, 3).join('/')}: moved by less than a screen at ${size}`, !!now && Math.abs(now[1] - at[1]) < high, `"${at?.[0].slice(0, 40)}" at ${at?.[1]} is now at ${now?.[1]}`); }
  await s.close();
}
// the screen in front stays in front, and so does the tab
{ const s = await b.open({ store: w.store('owner'), path: '', size: 'duo' }), p = s.page, tab = seen(p.getByRole('button', { name: /^Payouts, tab/ }));
  await tab.click(); await settle(p); const h = await p.evaluate(() => document.body.innerText.includes('Payouts'));
  for (const size of ['duoland', 'duoopen', 'duo']) { await to(p, size); check(`owner: the Payouts tab stays at ${size}`, h && await tab.getAttribute('aria-selected') === 'true'); }
  await s.close(); }
await b.close(); site.close();
console.log(`${bad} faults`);
process.exit(bad ? 1 : 0);
