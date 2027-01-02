// Shared by the preview scripts: signs people in the way the app stores it (secure storage keys, session rows) and opens
// screens in a browser. Works only on a local seeded site ("held" smoke run, scripts/serve.mjs): it writes to its database.
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

export const PEOPLE = ['visitor', 'guest', 'owner', 'partner', 'investor', 'sales', 'guest_support', 'operations', 'finance', 'crew', 'admin'];
export const SIZES = { small: [320, 568], iphone: [393, 852], ipad: [1024, 1366], landscape: [852, 393], ipadland: [1366, 1024], fold: [673, 841], duo: [466, 678], duoopen: [669, 951], duoland: [951, 669], duobeside: [469, 669], iphone14: [390, 844], ipadair: [820, 1180], android: [412, 915] };
const sha = (s) => createHash('sha256').update(s).digest('hex');
const hex = () => randomBytes(32).toString('hex');

export function world(holdFile) {
  const hold = JSON.parse(readFileSync(holdFile, 'utf8'));
  if (!/^http:\/\/(localhost|127\.0\.0\.1):/.test(hold.base)) throw new Error('The preview only signs in to a local site.');
  const sql = (q) => execFileSync('psql', ['-w', '-qAt', '-v', 'ON_ERROR_STOP=1', '-h', process.env.PGHOST ?? '127.0.0.1', '-p', process.env.PGPORT ?? '5432', '-U', process.env.PGUSER ?? 'postgres', hold.db, '-c', q], { encoding: 'utf8' }).trim();
  const cookie = (k) => hold.cookies[k].slice(hold.cookies[k].indexOf('=') + 1);
  /** What the phone's secure storage holds for this person. */
  function store(who) {
    if (who === 'visitor') return {};
    if (who === 'guest' || who === 'owner') return { 'boook.token': cookie(who), 'boook.side': who };
    if (who === 'partner') { const key = hex(), id = sql('select id from app.partner order by created_at limit 1'); sql(`update app.partner set key_hash = app.token_hash('${key}') where id = '${id}'`); return { 'boook.partner': JSON.stringify({ id, key }), 'boook.side': 'partner' }; }
    if (who === 'investor') {
      const t = randomBytes(32).toString('base64url');
      sql(`insert into app.investor (name, email) select 'Ivy Investor', 'ivy.investor@example.test' where not exists (select from app.investor where email = 'ivy.investor@example.test')`);
      sql(`insert into app.investor_session (token_sha256, investor_id, expires_at) select '${sha(t)}', id, now() + interval '1 day' from app.investor where email = 'ivy.investor@example.test'`);
      return { 'boook.investor': t, 'boook.side': 'investor' };
    }
    const c = JSON.parse(Buffer.from(cookie(who).split('.')[0], 'base64url').toString()), t = hex();
    // the hub is not running: a check time ahead keeps the session from asking it
    sql(`insert into app.staff_app_session (token_hash, staff_id, sid, role, aal, sfa, mv, checked_at, device, expires_at) values ('${sha(t)}', '${c.staff_id}', '${c.sid}', '${c.role}', 'aal2', extract(epoch from now())::bigint + 3600, ${c.mv}, now() + interval '4 hours', 'preview', now() + interval '10 hours')`);
    return { 'boook.staff.token': t, 'boook.side': 'staff' };
  }
  /** Signs in a guest or an owner by email, as the sign-in link does. */
  function signIn(email, side = 'guest') { const t = hex(); sql(`insert into app.customer_session (token_hash, customer_id, expires_at, via) select app.token_hash('${t}'), id, now() + interval '1 day', 'app' from app.customer where email = '${email}'`); return { 'boook.token': t, 'boook.side': side }; }
  const one = (q) => { try { return sql(q); } catch { return ''; } };
  // a month's statement for the owner, made by the site's own function from one repair, so the statement screens have content
  if (!one('select 1 from app.owner_statement limit 1')) one(`with o as (select id from app.owner limit 1), e as (insert into app.owner_expense (owner_id, listing_id, spent_on, amount_cents, category, note, charge_owner) select o.id, '${hold.property}', (date_trunc('month', now()) - interval '10 days')::date, 8450, 'repair', 'New kitchen tap', true from o returning owner_id) select count(*) from e`);
  if (!one('select 1 from app.owner_statement limit 1')) { one(`select app.statement_build((select id from app.owner limit 1), (date_trunc('month', now()) - interval '1 month')::date)`); one(`update app.owner_statement set status = 'sent', sent_at = now()`); }
  // a long stay's check-in visit, so the crew's visit screen has one
  if (!one('select 1 from app.checkin_visit limit 1')) one(`insert into app.checkin_visit (booking_id, seq, due_on) values ('${hold.booking}', 1, current_date + 1)`);
  const id = {
    visit: one('select id from app.checkin_visit limit 1'),
    listing: hold.listing, property: hold.property, booking: hold.booking, stay: hold.stay, lead: hold.lead,
    slug: one(`select slug from app.listing where id = '${hold.listing}'`), offer: one('select token from app.offer order by sent_at desc nulls last limit 1'), call: one('select token from app.lead_meeting limit 1'), request: one('select token from app.booking order by placed_at desc limit 1'),
    agreement: one(`select token from app.party_agreement where status = 'sent' and owner_id is not null limit 1`), payment: one(`select id from app.payment where status in ('created', 'pending') limit 1`), turnover: one('select id from app.turnover limit 1'),
    issue: one('select id from app.stay_issue limit 1'), thread: one('select id from app.chat_thread limit 1'), owner: one('select id from app.owner limit 1'), statement: one(`select id from app.owner_statement where status <> 'void' order by status desc limit 1`)
  };
  return { hold, sql, store, signIn, id };
}

/** What fills the newer screens: a house guide, saved places, supplies, price rules, a guest's asks, a second crew job. Safe to run again. */
export function fill(w) {
  const { hold, sql } = w, twice = 'on conflict do nothing';
  sql(`insert into app.house_guide (listing_id, wifi_name, wifi_password, parking, heating, garbage, appliances, shutoffs, nearby, updated_by)
    select x::uuid, 'Loft Guest', 'maple-river-42', 'Spot 12 on level P1. Put the pass from the hall drawer on the dashboard. Visitors park on the street after 6 p.m.', 'The thermostat is beside the bedroom door. Please keep it between 18 and 23.', 'Tuesday morning. Blue bin for paper and cans, green bin for food. Both bins stand behind the building.', 'The washer needs its door pushed until it clicks. The coffee maker takes ground coffee.', 'The water shut-off is under the kitchen sink. The breaker panel is in the hall closet.', 'A grocery store and a coffee shop are at the corner. The streetcar stops across the street.', 'owner' from unnest(array['${hold.listing}', '${hold.property}']) x ${twice}`);
  sql(`insert into app.saved_place (customer_id, listing_id) select k.customer_id, l.id from app.booking k, (select id from app.listing where status = 'live' and category = 'property' order by title limit 4) l where k.id = '${hold.booking}' ${twice}`);
  sql(`insert into app.stock_item (listing_id, name, unit, count, low_at, buy_note, counted_at) values (null, 'Hand soap', 'bottles', 5, 2, 'The warehouse store, twelve in a box', now()), (null, 'Bath towels', 'pieces', 3, 6, null, now()), ('${hold.listing}', 'Dishwasher tablets', 'pieces', 14, 10, null, null) ${twice}`);
  if (sql('select count(*) from app.price_rule') === '0') sql(`insert into app.price_rule (listing_id, kind, name, active, pct, start_date, end_date, yearly) values (null, 'season', 'Summer', false, 20, '2027-06-15', '2027-09-05', true), (null, 'weekend', 'Weekend', true, 15, null, null, false)`);
  // a note, and two local businesses: one is the guest's own, one nobody has claimed
  sql(`insert into app.note_post (slug, title, description, body_md, topic_id, persona_id, status, source, published_at) values ('packing-for-a-lake-week', 'Packing for a week at the lake', 'What to bring for a week at a cottage, and what is already there.', '## What to bring' || repeat(chr(10) || chr(10) || 'Towels for the beach, a warm layer for the evening and shoes that may get wet.', 14), 'arrival', 'desk', 'published', 'seed', now()) ${twice}`);
  const local = (id, name, kinds, town, lat, lng) => ({ id, name, kinds, style: 'business', listed: true, town, region: 'ON', lat, lng, website: `https://${id}.example.test/`, phone: '+15555550101', email: null });
  if (sql(`select count(*) from app.supply_business where source_id = 'demo-pine'`) === '0') {
    sql(`select app.supply_import('${JSON.stringify({ release: 'demo', rows: [local('demo-pine', 'Pine Bay Cottages', ['stay'], 'Huntsville', 45.33, -79.22), local('demo-dock', 'Maple Dock Boats', ['boat'], 'Toronto', 43.64, -79.38)] })}'::jsonb)`);
    sql(`update app.supply_business set customer_id = (select customer_id from app.booking where id = '${hold.booking}'), claimed_at = now() where source_id = 'demo-pine'`);
  }
  // a document that waits for a signature, one at each desk
  if (sql(`select count(*) from app.sign_doc where title = 'Pool rules'`) === '0') {
    const key = 'sign/2026/12/00000000-0000-4000-8000-000000000001.pdf', sum = '0'.repeat(64);
    sql(`with d as (insert into app.sign_doc (title, desk, status, file_key, file_sha256, bytes, pages, sent_key, sent_sha256, sent_at) select 'Pool rules', x, 'sent', '${key}', '${sum}', 48200, 2, '${key}', '${sum}', now() from unnest(array['sales', 'guest_support', 'operations', 'finance']) x returning id) insert into app.sign_doc_signer (doc_id, place, name, email, told_at, told_count) select id, 0, 'Wes Waters', 'wes@example.test', now(), 1 from d`);
  }
  sql(`insert into app.stay_ask (booking_id, kind, want_time, note, status, amount_cents) values ('${hold.booking}', 'early_check_in', '13:00', 'Our flight lands at 11 and we have a small child.', 'asked', 0), ('${hold.booking}', 'late_check_out', '14:00', null, 'approved', 4500) ${twice}`);
}

/** One browser for a run; `open` gives a page as one person, at one size, on one link. */
export async function browser(preview, onOpen) {
  const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  async function open({ store, path, size = 'iphone', os = 'ios', dark = false, scale = 1, text = 1 }) {
    const [width, height] = Array.isArray(size) ? size : SIZES[size];
    onOpen?.();
    const ctx = await b.newContext({ viewport: { width, height }, deviceScaleFactor: scale, reducedMotion: 'reduce', colorScheme: dark ? 'dark' : 'light', hasTouch: true, serviceWorkers: 'block' });
    await ctx.addInitScript((s) => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(`secure:${k}`) === null) localStorage.setItem(`secure:${k}`, v); }, store);
    // pictures from outside the site: a sandbox may not reach them, and waiting for them makes every screen slow
    if (process.env.OFFLINE) await ctx.route((u) => !/^(127\.0\.0\.1|localhost)$/.test(u.hostname) && /^https?:/.test(u.protocol), (r) => r.abort());
    const page = await ctx.newPage(); const faults = [];
    page.on('pageerror', (e) => faults.push(`thrown: ${String(e.message).slice(0, 200)}`));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|Not allowed to load local resource: file:|React does not recognize the|Received `%s` for a non-boolean attribute|useNativeDriver/.test(m.text())) faults.push(`console: ${m.text().slice(0, 240)}`); });
    page.on('response', (r) => { if (r.status() >= 400) faults.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}${new URL(r.url()).search}`.slice(0, 200)); });
    await page.goto(`${preview}/__preview?os=${os}${text > 1 ? `&text=${text}` : ''}${path ? `&url=${encodeURIComponent(`https://boook.ca${path}`)}` : ''}`);
    await settle(page);
    return { page, faults, close: () => ctx.close() };
  }
  return { open, close: () => b.close() };
}
/** Waits until no loading placeholder is left and the network is quiet. */
export async function settle(page) {
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
  await page.waitForFunction(() => !document.querySelector('[aria-label="Loading"]') || ![...document.querySelectorAll('[aria-label="Loading"]')].some((e) => e.checkVisibility()), null, { timeout: 15_000 }).catch(() => {});
  await page.waitForTimeout(150);
  // a sheet slides in: wait until it stands
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity), null, { timeout: 3000 }).catch(() => {});
}

/** Runs in the page: what is wrong with the screen in front. */
export function look() {
  const out = [], W = innerWidth, text = document.body.innerText, seen = (e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  if (text.replace(/\s/g, '').length < 25) out.push('empty screen');
  if (/could not be shown/.test(text)) out.push('error screen (boundary)');
  for (const m of text.match(/\bundefined\b|\bNaN\b|\[object Object\]|\bnull\b|Invalid Date|\{\{|(?<![\/\w-])\d{4}-\d\d-\d\d(T[\d:]+)?/g) ?? []) out.push(`text "${m}"`);
  if (document.querySelector('iframe')) out.push('a web page inside the app');
  if ([...document.querySelectorAll('[aria-label="Loading"]')].some(seen)) out.push('still loading');
  const scrolls = (e) => { for (let p = e.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p); if ((s.overflowX === 'auto' || s.overflowX === 'scroll') && p.scrollWidth > p.clientWidth + 2) return true; } return false; };
  // an open sheet is the screen in front
  const front = [...document.querySelectorAll('[aria-modal="true"]')].filter(seen).at(-1) ?? document.getElementById('root'), words = [];
  for (const e of front.querySelectorAll('*')) {
    if (!seen(e)) continue;
    const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (own && (r.right > W + 1 || r.left < -1) && !scrolls(e)) out.push(`off the side: "${e.textContent.slice(0, 40)}"`);
    if (own) for (const n of e.childNodes) if (n.nodeType === 3 && n.textContent.trim()) {
      // what of these words shows, inside every part that cuts them off
      const g = document.createRange(); g.selectNodeContents(n);
      for (const q of g.getClientRects()) { let [l, t, rr, b] = [q.left, q.top, q.right, q.bottom]; for (let p = e; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflow !== 'visible') { const c = p.getBoundingClientRect(); l = Math.max(l, c.left); t = Math.max(t, c.top); rr = Math.min(rr, c.right); b = Math.min(b, c.bottom); } if (rr - l > 3 && b - t > 3) words.push([l, t, rr, b, e, n.textContent.trim().slice(0, 30)]); }
    }
    if (own && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow === 'visible' && getComputedStyle(e).display !== 'inline') out.push(`text overflows: "${e.textContent.slice(0, 40)}"`);
    if (e.type === 'checkbox' || e.querySelector(':scope > input[type=checkbox]')) continue; // the phone draws its own switch
    if (/^(button|link|tab|radio|menuitem)$/.test(e.getAttribute('role') ?? '') || /^(BUTTON|A)$/.test(e.tagName) || (e.tabIndex === 0 && getComputedStyle(e).cursor === 'pointer')) {
      const name = e.getAttribute('aria-label') ?? e.textContent;
      if (getComputedStyle(e).display === 'inline') continue; // a link inside a sentence
      // the browser's stand-in for the phone's own back button is smaller than the real one
      if (name !== 'Go back' && (r.height < 43.5 || r.width < 43.5) && !e.hasAttribute('disabled')) out.push(`small button ${Math.round(r.width)}x${Math.round(r.height)}: "${name.slice(0, 40)}"`);
    }
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) && r.height < 43.5 && !/file|checkbox/.test(e.type)) out.push(`small field ${Math.round(r.height)}: "${e.getAttribute('aria-label') ?? e.placeholder}"`);
    if ((e.getAttribute('role') === 'button') && !(e.getAttribute('aria-label') ?? e.textContent).trim()) out.push('button with no name');
  }
  const over = (a, b) => { const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); return w > 3 && h > 5; };
  // a bar or button on top of a scrolling page hides what is under it: only words both on top count
  const top = (a) => { const x = (a[0] + a[2]) / 2, y = (a[1] + a[3]) / 2, hit = document.elementFromPoint(x, y); return !hit || a[4].contains(hit) || hit.contains(a[4]); };
  const on = words.filter((a) => a[3] > 0 && a[1] < innerHeight && top(a));
  // words must stand out from what is behind them (3 to 1 at least; a switched off button is allowed to be faint)
  const rgb = (v) => { const m = v.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0]; return [m[0], m[1], m[2], m[3] ?? 1]; };
  const lum = (v) => { const [r, g, b] = v.map((x) => { const y = x / 255; return y <= 0.04 ? y / 12.92 : ((y + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  for (const a of on) {
    if (a[4].ownerSVGElement) continue; // drawn words take their colour and what is behind them from the drawing
    const e = a[4]; let faint = false, img = false; const under = [];
    for (let p = e; p; p = p.parentElement) { const cs = getComputedStyle(p); if (Number(cs.opacity) < 0.95 || p.getAttribute('aria-disabled') === 'true') faint = true; if (cs.backgroundImage !== 'none' || p.querySelector(':scope > img')) img = true; const b = rgb(cs.backgroundColor); if (b[3] > 0) under.push(b); if (b[3] === 1) break; }
    if (faint || img || !under.length || under.at(-1)[3] !== 1) continue;
    const mix = (f, b) => [0, 1, 2].map((i) => f[i] * f[3] + b[i] * (1 - f[3])), bg = under.slice(0, -1).reduceRight((b, f) => mix(f, b), under.at(-1).slice(0, 3)), fg = mix(rgb(getComputedStyle(e).color), bg);
    const [x, y] = [lum(fg), lum(bg)].sort((m, n) => n - m); if ((x + 0.05) / (y + 0.05) < 3) out.push(`hard to read (${((x + 0.05) / (y + 0.05)).toFixed(1)} to 1): "${a[5]}"`);
  }
  for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) if (on[i][4] !== on[j][4] && !on[i][4].contains(on[j][4]) && !on[j][4].contains(on[i][4]) && over(on[i], on[j])) out.push(`words on words: "${on[i][5]}" and "${on[j][5]}"`);
  return [...new Set(out)];
}
/** Makes the page as tall as its longest list, so one picture shows all of the screen. */
export async function whole(page, max = 2600) {
  const v = page.viewportSize();
  const more = await page.evaluate(() => Math.max(0, ...[...([...document.querySelectorAll('[aria-modal="true"]')].filter((e) => e.checkVisibility()).at(-1) ?? document.getElementById('root')).querySelectorAll('*')].filter((e) => e.checkVisibility() && /auto|scroll/.test(getComputedStyle(e).overflowY)).map((e) => e.scrollHeight - e.clientHeight)));
  if (more > 4) { await page.setViewportSize({ width: v.width, height: Math.min(max, v.height + more) }); await page.waitForTimeout(250); }
  return () => page.setViewportSize(v);
}
