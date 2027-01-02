// The smoke, contract, SEO and end-to-end run against the built server (the local stand-in for the CI steps after
// `next build`): a fresh database, a fake hub, the real server on PORT, then every R1 acceptance item over HTTP.
//   npm run build && npm run test:smoke
import { ACTIONS } from '../../src/server/mobile/staff/actions.ts';
import { samplePdf } from '@almash/kit/sign-docs/sample';
import { signAirwallexWebhook } from '@almash/kit/payments';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer, get as httpGet, type Server } from 'node:http';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { FakeHub } from '@almash/kit/src/sso/fake-hub.ts';
import { runConformance } from '@almash/kit/src/internal/conformance.ts';
import { signRequest } from '@almash/kit/src/internal/sign.ts';
import { runAudit } from '@almash/kit/src/seo/audit.ts';
import { lintCopy, visibleText } from '@almash/kit/src/lint/copy-rules.ts';
import { negativeHits } from '@almash/kit/src/seo/copy-lint.ts';
import { newSession, seal } from '@almash/kit/src/sso/session.ts';

import { barFor, groupsFor, homeOf, mayOpen, youFor } from '../../src/features/portal/nav.ts';
import { ROLES } from '../../src/server/mobile/staff/doc.ts';

// a drawn signature: a small PNG with one line
const GINA_SIGNATURE = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAJYAAAAtCAAAAABpZ82IAAABEUlEQVR42u2YwRaEIAhF3/r9//86ZxZTaZI8pTkucFOZwhUIMZQtGxIrsRIrsRKrafy27bDIGS68TnW97IJ14Ihc+A+VyvUylnG/hjUVrSYJg7BILoE1ExU5GEudBuPgeQqrCldOOJiOHhmrVtkC0OFgDauWBl9c1AY7BTxw0dlXLXOAddd2TGpsZHFRwLpbHcJS+44zuITejskhyDSKAc0uvj64HeDOT49R5FwVihKZbi76kxm9CUJPnvfvdjH1Y9mFXWXeLGvpQoSxWvn07kmmBRBDpZRW52t7ICJcKBaiHFfSiKL6afOUG+P9FGFU0iFnNBBXoKVStJQAAR0shgkNPVXvA5W/RhIrsRIrsYLaB/odRJ6xLjVGAAAAAElFTkSuQmCC';

const PORT = Number(process.env.SMOKE_PORT ?? 3106), BASE = `http://localhost:${PORT}`;
const PG = { PGHOST: process.env.PGHOST ?? '127.0.0.1', PGPORT: process.env.PGPORT ?? '55406', PGUSER: process.env.PGUSER ?? 'postgres' };
const DB = process.env.SMOKE_DB ?? 'boook_smoke';
const sql = (q: string): string => execFileSync('psql', ['-Atq', '-v', 'ON_ERROR_STOP=1', '-d', DB, '-c', q], { env: { ...process.env, ...PG }, encoding: 'utf8' }).trim();
const results: Array<{ name: string; ok: boolean; detail?: string }> = [];
const check = (name: string, ok: boolean, detail?: string) => { results.push({ name, ok, detail: ok ? undefined : detail }); if (!ok) console.log(`FAIL ${name}${detail ? `  (${detail})` : ''}`); };
// one page of every SEO family, added to the kit's sitemap sample (the rentals pages are not in the sample)
const SEO_URLS = '/stays,/stays/apartment,/stays/townhouse/3-bedroom,/boats/jet-ski,/chauffeur/airport-transfer,/compare,/compare/stay-options/monthly-rental-vs-nightly-rental,/for,/for/corporate,/in,/in/canada-alberta';
/** A check that opens pages in a browser. A held run (SMOKE_HOLD) is only there to be used, so it skips these and needs no browser. */
const browserTool = (cmd: string, args: string[], env: Record<string, string>) => new Promise<{ code: number | null; out: string }>((res) => {
  if (process.env.SMOKE_HOLD) { res({ code: 0, out: '' }); return; }
  let out = ''; const c = spawn(cmd, args, { env: { ...process.env, ...env } });
  c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; }); c.on('close', (code) => res({ code, out }));
});
const get = (path: string, init: RequestInit = {}) => fetch(BASE + path, { redirect: 'manual', ...init });
// no soft 404s and no meta-refresh redirects (docs/almash-port/design-rules-reels.md, HTTP status): a missing page is a
// real 404 and a redirect a real 307 or 308 with its Location header, never a streamed 200. Never loosen these.
const is404 = async (r: Response): Promise<boolean> => r.status === 404;
const redirectsTo = async (r: Response, to: string): Promise<boolean> => [307, 308].includes(r.status) && (r.headers.get('location') ?? '').includes(to);
const future = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

let server: ChildProcess | null = null;
let hubClose: (() => Promise<void>) | null = null;
let feed: Server | null = null;
const FEED_PORT = Number(process.env.SMOKE_FEED_PORT ?? PORT + 400);
// the central feeds (careers roles and the shared phone line) as almash.ca would serve them
const feedState: { line: string | null; up: boolean; ics: string; cars: Array<Record<string, unknown>>; fleet: Array<[string, number]> } = { line: null, up: true, ics: '', cars: [], fleet: [['Sample Sedan', 81], ['Sample Wagon', 92]] };
async function main() {
  // ---------------------------------------------------------------- database
  execFileSync('bash', ['scripts/db-reset.sh', DB], { env: { ...process.env, ...PG }, stdio: 'ignore' });
  sql(`update app.place set population = 1000, lat = 43.65, lng = -79.38 where slug = 'toronto';
       insert into app.area (id, city_id, name) values ('king-west', 'toronto', 'King West');
       insert into app.listing (slug, category, title, description, location_label, city_id, area_id, price_cents, monthly_price_cents, price_unit, property_type, max_guests, bedrooms, beds, baths, amenities, exact_address, images) values
       ('smoke-loft-one', 'property', 'Smoke Loft One', 'A bright two bedroom loft with tall windows, a full kitchen and a quiet desk for work.', 'King West', 'toronto', 'king-west', 20000, 420000, 'night', 'loft', 4, 2, 2, 1, '{wifi,parking,workspace}', '77 Hidden Mews Unit 9', '[]'),
       ('smoke-loft-two', 'property', 'Smoke Loft Two', 'A three bedroom corner loft with a gym in the building and room for five guests.', 'King West', 'toronto', 'king-west', 26000, 510000, 'night', 'loft', 5, 3, 3, 2, '{wifi,gym}', '78 Hidden Mews', '[]'),
       ('smoke-loft-three', 'property', 'Smoke Loft Three', 'A compact one bedroom loft for two, steps from transit, with fast wifi.', 'King West', 'toronto', 'king-west', 18000, 380000, 'night', 'loft', 2, 1, 1, 1, '{wifi}', '79 Hidden Mews', '[]');`);
  const adminId = randomUUID();

  // ---------------------------------------------------------------- fake hub and the server
  const hub = await FakeHub.create();
  const hubSrv = await hub.listen({ staff: { id: adminId, email: 'ada.admin@example.test', name: 'Ada Admin', role: 'admin', aal: 'aal2' }, redirects: { boook: `${BASE}/sso/callback` },
    customer: { id: 'c-smoke', email: 'gina@example.test' }, customerRedirects: { boook: `${BASE}/account/almash/callback` } });
  hubClose = hubSrv.close;
  feed = createServer((req, res) => {
    const u = new URL(req.url ?? '/', `http://localhost:${FEED_PORT}`);
    if (!feedState.up) { res.writeHead(503).end(); return; }
    res.setHeader('content-type', 'application/json');
    if (u.pathname === '/api/careers/roles' && u.searchParams.get('business') === 'boook') res.end(JSON.stringify({ updated_at: new Date().toISOString(), roles: [
      { id: 'guest-support-1', title: 'Guest Support Agent', business: 'boook', type: 'Full time', location: 'Remote', summary: 'Answer guests before and during their stay.', apply_url: `http://localhost:${FEED_PORT}/careers/apply?role=guest-support-1` },
      { id: 'evil-1', title: 'Bad Link Role', business: 'boook', type: null, location: null, summary: '', apply_url: 'https://evil.example.test/apply' }] }));
    // read on minute 0 and 30 only: without it the tick check failed when a run got there at that minute
    else if (u.pathname === '/api/public/supply') res.end(JSON.stringify({ v: 1, items: [], next: null }));
    else if (u.pathname === '/api/line') res.end(JSON.stringify({ phone_e164: feedState.line }));
    else if (u.pathname === '/api/public/fleet') res.end(JSON.stringify({ v: 1, cars: feedState.fleet.map(([name, daily_cad]) => ({ id: name.toLowerCase().replace(/ /g, '-'), name, make: 'Sample', model: name, year: 2022, class: 'standard', seats: 5, transmission: 'Automatic', fuel: 'Gas', area: 'Toronto',
      daily_cad, weekly_cad: null, monthly_cad: null, km_per_day: 200, photo: null, photo_alt: null, url: 'https://carmacars.ca/cars/sample', book_url: 'https://carmacars.ca/cars/sample' })) }));
    else if (u.pathname === '/feed.ics') { res.setHeader('content-type', 'text/calendar'); res.end(feedState.ics); }
    else if (u.pathname === '/api/channel/v1/cars' && req.headers.authorization === 'Bearer smoke-cars') {
      const answer = (status: string) => res.end(JSON.stringify({ ok: true, data: { status } }));
      if (req.method !== 'POST') return answer('live');
      let raw = ''; req.on('data', (x) => { raw += String(x); }).on('end', () => { feedState.cars.push(JSON.parse(raw) as Record<string, unknown>); answer('received'); });
    } else res.writeHead(404).end('{}');
  }).listen(FEED_PORT, '127.0.0.1');
  const key = { id: 'hub-to-boook-test', secret: randomBytes(32).toString('hex') }, other = { id: 'hub-to-other-test', secret: randomBytes(32).toString('hex') };
  const tick = randomBytes(24).toString('hex'), link = randomBytes(24).toString('hex'), stripeSecret = `whsec_${randomBytes(16).toString('hex')}`;
  const sessionSecret = randomBytes(32).toString('hex');
  const settings: NodeJS.ProcessEnv = { ...process.env, PORT: String(PORT), HOSTNAME: '127.0.0.1', APP_ENV: 'test', APP_URL: BASE, DATA_BACKEND: 'postgres',
    DATABASE_URL: `postgres://boook_app:local-only@${PG.PGHOST}:${PG.PGPORT}/${DB}`, HUB_PUBLIC_URL: hubSrv.url, HUB_INTERNAL_URL: hubSrv.url, SESSION_SECRET: sessionSecret, SSO_AUDIENCE: 'boook',
    INTERNAL_KEY_ID: key.id, INTERNAL_KEY_SECRET: key.secret, HUB_KEY_ID: 'boook-to-hub-test', HUB_KEY_SECRET: randomBytes(32).toString('hex'), TICK_SECRET: tick, LINK_SIGNING_KEY: link, VISITOR_SALT: 'smoke', FIELD_KEY_1: randomBytes(32).toString('base64'), PAYMENTS_PROVIDER: 'fake', STRIPE_WEBHOOK_SECRET: stripeSecret, CAREERS_FEED_URL: `http://localhost:${FEED_PORT}`, LINE_FEED_URL: `http://localhost:${FEED_PORT}`, AJAR_FEED_BASE: `http://localhost:${FEED_PORT}`, CARS_PARTNER_BASE: `http://localhost:${FEED_PORT}`, CARS_PARTNER_KEY: 'smoke-cars', CAR_FEED_BASE: `http://localhost:${FEED_PORT}` };
  const startSite = async (more: Record<string, string> = {}) => {
    server = spawn(process.execPath, ['scripts/serve.mjs'], { stdio: ['ignore', 'ignore', 'inherit'], env: { ...settings, ...more } });
    for (let i = 0; i < 60; i++) { try { if ((await get('/api/health')).status) break; } catch { await new Promise((r) => setTimeout(r, 500)); } }
  };
  await startSite();

  // ---------------------------------------------------------------- health and headers
  const h = await get('/api/health'); const hj = await h.json() as Record<string, unknown>;
  check('health: 200, schema equals db_schema', h.status === 200 && hj.ok === true && hj.schema === hj.db_schema && hj.biz === 'boook', JSON.stringify(hj));
  const home = await get('/'); const homeHtml = await home.text();
  const csp = home.headers.get('content-security-policy') ?? '';
  check('home answers 200 with the schema header', home.status === 200 && home.headers.get('x-almash-schema') === hj.schema);
  check('nonce CSP, frame-ancestors none, HSTS, nosniff', /script-src 'self' 'nonce-[^']+'/.test(csp) && csp.includes("frame-ancestors 'none'") && !!home.headers.get('strict-transport-security') && home.headers.get('x-content-type-options') === 'nosniff', csp.slice(0, 120));
  check('every inline script carries the nonce', [...homeHtml.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)([^>]*)>/g)].every((m) => /nonce=/.test(m[1]!)));
  check('no invented testimonials on the home page', !/testimonial|what our clients say|★★★★★/i.test(homeHtml));

  // ---------------------------------------------------------------- the old admin is gone
  for (const p of ['/api/admin/listings', '/api/admin/inquiries', '/api/inquiries', '/api/listings']) { const r = await get(p, { headers: { 'x-admin-key': 'anything' } }); check(`old route ${p} is gone`, r.status === 404, `got ${r.status}`); }
  const adminPage = await get('/admin');
  check('/admin sends a visitor to hub sign-in', adminPage.status === 307 && (adminPage.headers.get('location') ?? '').includes('/sso/start'), `${adminPage.status} ${adminPage.headers.get('location')}`);
  check('/staff sends a visitor to hub sign-in', (await get('/staff')).status === 307);
  check('private pages are noindex', ((await get('/staff')).headers.get('x-robots-tag') ?? '').includes('noindex'));

  // ---------------------------------------------------------------- pages, redirects, 404
  const pages = ['/', '/book', '/owners', '/contact', '/terms', '/privacy', '/about', '/faq', '/answers', '/answers/rent-boat-toronto', '/indexnow.txt', '/how-it-works', '/cancellation-policy', '/guides', '/guides/boat-and-jet-ski-licence-ontario', '/guides/toronto-short-term-rental-rules', '/link-expired', '/guide', '/rewards', '/careers', '/rentals', '/book/smoke-loft-one', '/rentals/loft/toronto', '/rentals/loft/king-west', '/rentals/loft/monthly/toronto', '/robots.txt', '/sitemap.xml', '/llms.txt', '/llms-full.txt', '/og?title=Test'];
  const bodies = new Map<string, string>();
  for (const p of pages) { const r = await get(p); bodies.set(p, r.headers.get('content-type')?.startsWith('image') ? '' : await r.text()); check(`GET ${p} answers 200`, r.status === 200, `got ${r.status}`); }
  check('the share image is a PNG (REQ-090)', (await get('/og?title=Test')).headers.get('content-type') === 'image/png');
  for (const [from, to] of [['/for-owners', '/owners'], ['/for-vehicles', '/post-a-listing'], ['/for-investors', '/owners'], ['/concierge', '/book'], ['/calculator', '/owners#calculator'],
    // what Boook stopped doing (requirements, Dec 24): one permanent step to the nearest page that is there
    ['/tickets', '/book'], ['/tickets/concerts/pair/in/canada-ontario-toronto', '/in/canada-ontario-toronto'], ['/manage', '/list-your-property'], ['/manage/listing/condo/in/canada-ontario-toronto', '/host/condo/how-to-list/in/canada-ontario-toronto'], ['/go/tickets', '/book'],
    ['/stays/penthouse/2-bedroom/in/canada-ontario-toronto', '/stays/condo/2-bedroom/in/canada-ontario-toronto'], ['/stays/house/6-bedroom', '/stays/house'], ['/host/villa', '/host/house'], ['/rentals/villa/toronto', '/rentals']] as const) {
    const r = await get(from); check(`redirect ${from} is kept`, [301, 302, 307, 308].includes(r.status) && (r.headers.get('location') ?? '').endsWith(to), `${r.status} ${r.headers.get('location')}`); }
  for (const p of ['/nope', '/book/no-such-place', '/rentals/castle/toronto', '/rentals/loft/atlantis', '/my-request/' + 'a'.repeat(40)]) check(`missing page ${p} answers 404`, await is404(await get(p)));
  const sample = sql(`select slug from app.listing where is_sample order by slug limit 1`);
  const sampleRes = await get(`/book/${sample}`), sampleHtml = await sampleRes.text(), bookHtml = await (await get('/book')).text();
  check('no sample listing is on the site: its page is 404 and /book shows none', await is404(sampleRes) && bookHtml.includes('/book/smoke-loft-one') && !bookHtml.includes('Sample listing') && !bookHtml.includes(sample));
  check('samples are not in the sitemap; real listings and gated place pages are', !bodies.get('/sitemap.xml')!.includes(sample) && bodies.get('/sitemap.xml')!.includes('/book/smoke-loft-one') && bodies.get('/sitemap.xml')!.includes('/rentals/loft/toronto'));
  // acceptance 5: no exact address anywhere public
  check('no exact address on any public page or in page source', [...bodies.values(), sampleHtml].every((b) => !/Hidden Mews|exact_address/i.test(b)));
  // copy: no long dashes, positive wording on the search pages
  const dash = [...bodies.entries()].filter(([p, b]) => !p.includes('.') && lintCopy(visibleText(b)).length > 0).map(([p, b]) => `${p}: ${lintCopy(visibleText(b))[0]!.excerpt}`);
  check('no long dashes in page copy', dash.length === 0, dash.slice(0, 3).join(' | '));
  // no SEO page text runs off the side of the screen (kit seo-overflow, REQ-081): the kit's check over the built site's sitemaps
  { const o = await browserTool('npx', ['almash-seo-overflow', '--scope', '.seo-body', '--urls', SEO_URLS + ',/rentals/loft/toronto,/rentals/loft/monthly/toronto'], { BASE_URL: BASE });
    check('no SEO page text runs off the screen', o.code === 0, o.out.slice(0, 2500)); }
  { const o = await browserTool('node', ['node_modules/@almash/kit/bin/float-overlap.mjs', '--wait', '4'], { BASE_URL: BASE });
    check('floating parts never overlap: game popup, chat, help (almash-float-overlap, REQ-087)', o.code === 0, o.out.slice(0, 2500)); }
  { const o = await browserTool('node', ['node_modules/@almash/kit/bin/page-width.mjs', '--max', '40'], { BASE_URL: BASE });
    check('no page scrolls sideways at 375 or 1440 (almash-page-width, REQ-089)', o.code === 0, o.out.slice(0, 2500)); }
  // the logo, menu, search and saved links read at the top of one page per layout
  { const o = await browserTool('node', ['scripts/check-header.mjs', '/,/book,/book/smoke-loft-one,/owners,/contact,/faq,/stays,/rentals,/rentals/loft/toronto,/stays/condo/in/canada-ontario-toronto,/cars-for-rent,/saved,/account/sign-in'], { BASE_URL: BASE });
    check('the header reads on every kind of page at 375 and 1440 (check-header)', o.code === 0, o.out.slice(0, 2500)); }
  const neg = ['/book', '/rentals', '/rentals/loft/toronto', '/book/smoke-loft-one'].flatMap((p) => negativeHits(visibleText(bodies.get(p)!).replace(/<[^>]+>/g, ' ')).map((x) => `${p}: ${x.phrase}`));
  check('search pages use positive wording', neg.length === 0, neg.slice(0, 3).join(' | '));

  // ---------------------------------------------------------------- acceptance 1: a stay request
  const post = (body: unknown, headers: Record<string, string> = {}) => fetch(`${BASE}/api/capture`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, 'x-real-ip': '203.0.113.7', ...headers }, body: JSON.stringify(body) });
  const req = await post({ form: 'stay_request', listing: 'smoke-loft-one', check_in: future(10), check_out: future(13), guests: 2, name: 'Gina Guest', email: 'gina@example.test', phone: '(416) 555-0100', message: 'Arriving late', consent_marketing: true });
  const rj = await req.json() as { number?: string; token?: string; estimate_cents?: number; error?: string };
  check('stay request is accepted', req.status === 200 && /^BK-\d+$/.test(rj.number ?? ''), JSON.stringify(rj));
  check('one lead and one booking order in group new', sql(`select count(*) from app.lead where source = 'stay_request'`) === '1' && sql(`select app.booking_status_group(status) from app.booking`) === 'new');
  check('estimate is price times nights, not times guests', rj.estimate_cents === 60000, String(rj.estimate_cents));
  check('stay_request_received is queued in the BOOOK theme', sql(`select count(*) from app.notification_outbox where to_address = 'gina@example.test' and subject like 'We have your stay request%' and html like '%#C9A84C%' and category = 'transactional'`) === '1');
  check('phone stored in E.164 form', sql(`select phone from app.customer where email = 'gina@example.test'`) === '+14165550100');
  const mine = await (await get(`/my-request/${rj.token}`)).text();
  check('my request page shows the request and no address', mine.includes(rj.number!) && !/Hidden Mews/.test(mine));
  const bad = await post({ form: 'stay_request', listing: 'smoke-loft-one', check_in: future(5), check_out: future(5), name: 'A', email: 'a@example.test' });
  check('a refusal is in plain words', bad.status === 400 && /after the check-in/.test(((await bad.json()) as { error: string }).error));
  check('a form from another site is refused', (await post({ form: 'contact', name: 'X', email: 'x@example.test' }, { origin: 'https://evil.example.test' })).status === 403);
  check('contact form makes a lead', (await post({ form: 'contact', name: 'Olive Owner', email: 'olive@example.test', role: 'property_owner', market: 'Toronto', message: 'I own two condos' })).status === 200 && sql(`select role_hint from app.lead where email = 'olive@example.test'`) === 'property_owner');
  check('a second contact makes its own lead', (await post({ form: 'contact', name: 'Pat Partner', email: 'pat@example.test', message: 'A question about a boat' })).status === 200);
  const homeNow = bodies.get('/')!, five = ['car', 'boat', 'jet_ski', 'stay', 'chauffeur'];
  check('home: the bar and the search offer the five things and nothing Boook stopped doing', homeNow.includes('data-testid="kind-bar"') && five.every((k) => homeNow.includes(`href="/book?type=${k}"`) && homeNow.includes(`<option value="${k}"`)) && !/ticket|penthouse|villa|US market|Concierge|years|verified|hand-picked/i.test(visibleText(homeNow)));
  check('no removed address is in the sitemap', !/\/tickets|\/manage|\/rentals\/(villa|penthouse|mansion)/.test(bodies.get('/sitemap.xml')! + await (await get('/sitemaps/hubs.xml')).text()));
  // the buttons follow the database: who may do what in src/server/mobile/staff/actions.ts equals need_role in app.d_<name>
  const need = Object.fromEntries(sql(`select proname || '~' || (regexp_match(prosrc, 'need_role\\(([^)]*)\\)'))[1] from pg_proc where pronamespace = 'app'::regnamespace and proname like 'd\\_%' and prosrc like '%need_role(%'`).split('\n').map((l) => l.split('~') as [string, string]));
  const differ = Object.values(ACTIONS).filter((a) => need[`d_${a.name}`] !== undefined && a.roles && [...new Set(['admin', ...need[`d_${a.name}`]!.matchAll(/'(\w+)'/g)].map((m) => (typeof m === 'string' ? m : m[1])))].sort().join() !== [...a.roles].sort().join()).map((a) => a.name);
  check('every staff button shows to the roles the database lets press it', Object.keys(need).length > 50 && differ.length === 0, differ.join());
  // prize game
  const g = await fetch(`${BASE}/api/game`, { method: 'POST', headers: { origin: BASE, 'content-type': 'application/json', 'x-real-ip': '203.0.113.9', 'user-agent': 'smoke' }, body: JSON.stringify({ game: 'scratch' }) }); const gj = await g.json() as { play_id?: string; game?: string; games?: string[]; prize?: { label: string; short: string }; prizes?: unknown[] };
  check('prize game: the server draws a prize for the game asked for', g.status === 200 && !!gj.play_id && gj.game === 'scratch' && /off/.test(gj.prize?.label ?? '') && gj.prizes?.length === 3, JSON.stringify(gj).slice(0, 200));
  check('prize game: twelve games are on', gj.games?.length === 12);
  const claim = await post({ form: 'game_claim', name: 'Wynn', email: 'wynn@example.test', detail: { play_id: gj.play_id } }, { 'x-real-ip': '203.0.113.9', 'user-agent': 'smoke' });
  check('prize claim returns a code and queues the branded email', claim.status === 200 && /^BOOOK-/.test(((await claim.json()) as { code: string }).code) && sql(`select count(*) from app.notification_outbox where to_address = 'wynn@example.test' and subject like 'Your BOOOK prize%'`) === '1');
  // the same games in the phone app: the same draw and claim, and only the visitor that played may claim
  {
    const phone = (path: string, b: unknown, agent = 'BOOOK app') => fetch(`${BASE}/api/m/v1${path}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-real-ip': '203.0.113.19', 'user-agent': agent }, body: JSON.stringify(b) });
    const appFacts = (await (await get('/api/m/v1/flows/site')).json()) as { data: { game: { kinds: string[]; code_days: number } | null } };
    const ag = (await (await phone('/game', { game: 'coin' })).json()) as { ok: boolean; data: { play_id: string; game: string; prize: { label: string } } }, again = (await (await phone('/game', { game: 'dice' })).json()) as typeof ag;
    check('phone app: a prize game is drawn by the server, and a prize not yet claimed is shown again, not drawn again', appFacts.data.game?.kinds.length === 9 && ag.ok && ag.data.game === 'coin' && again.data.play_id === ag.data.play_id && again.data.prize.label === ag.data.prize.label);
    const appClaim = (agent?: string) => phone('/forms/game_claim', { name: 'Wren', email: 'wren@example.test', detail: { play_id: ag.data.play_id, game: 'coin' } }, agent);
    const other = await appClaim('another phone'), mine = await appClaim(), twice = await appClaim();
    check('phone app: the claim gives a code once, to the phone that played', other.status === 422 && mine.status === 200 && /^BOOOK-/.test(((await mine.json()) as { data: { code: string } }).data.code) && twice.status === 422 && sql(`select count(*) from app.notification_outbox where to_address = 'wren@example.test' and subject like 'Your BOOOK prize%'`) === '1', `${other.status} ${mine.status} ${twice.status}`);
    sql(`update app.setting set value = 'false' where key = 'game_enabled'`);
    const closed = await phone('/game', {});
    sql(`update app.setting set value = 'true' where key = 'game_enabled'`);
    check('phone app: no play while the prize games are off', closed.status === 404);
  }
  // beacon, tick, unsubscribe
  await fetch(`${BASE}/api/track`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, 'x-real-ip': '203.0.113.7', 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/130 Safari/537.36' }, body: JSON.stringify({ k: 'page_view', path: '/book', ref: 'https://www.google.com/search?q=x' }) });
  const beacon = (body: unknown) => fetch(`${BASE}/api/track`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, 'x-real-ip': '203.0.113.7', 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/130 Safari/537.36' }, body: JSON.stringify(body) });
  // Behind Caddy the app sees the container's address; the site's host arrives as X-Forwarded-Host (REQ-894: every browser POST was refused live).
  const behind = (origin: string) => fetch(`${BASE}/api/track`, { method: 'POST', headers: { 'content-type': 'application/json', origin, 'x-forwarded-host': 'boook.example', 'x-real-ip': '203.0.113.7', 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/130 Safari/537.36' }, body: JSON.stringify({ k: 'page_view', path: '/book' }) });
  const ownPost = await behind('https://boook.example');
  check(`proxy: a browser POST from the site itself (Origin = the forwarded host) is accepted (got ${ownPost.status} ${(await ownPost.text()).slice(0, 80)})`, ownPost.status !== 403);
  check('proxy: a POST from another website is refused', (await behind('https://other.example')).status === 403);
  await beacon({ k: 'cookie_choice', path: '/', choice: 'essential' }); await beacon({ k: 'client_error', path: '/book', message: 'x is not a function' });
  check('the cookie notice choice is recorded without a name', sql(`select choice from app.cookie_consent`) === 'essential');
  check('a browser error reaches site health', sql(`select count(*) from app.client_error where path = '/book'`) === '1');
  check('first-party beacon stores a page view', sql(`select count(*) from app.visitor_signal where path = '/book' and referrer = 'www.google.com'`) === '1');
  // Lens (REQ-103): a public page view with a click and its AI channel is stored; a booking page is refused; staff reads need a staff session
  const lens = (body: unknown, h: Record<string, string> = {}) => fetch(`${BASE}/api/lens`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, 'x-real-ip': '203.0.113.8', 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/130 Safari/537.36', ...h }, body: JSON.stringify(body) });
  const lensSid = randomUUID(), lensPv = randomUUID();
  const lensStart = await lens({ sid: lensSid, pv: lensPv, path: '/stays', vw: 1280, vh: 800, dh: 3000, start: true, ref: 'chatgpt.com' });
  await lens({ sid: lensSid, pv: lensPv, path: '/stays', vw: 1280, vh: 800, dh: 3000, depth: 60, fin: true, clicks: [{ k: 'c', x: 500, y: 400, sel: 'a.cta', t: 10 }] });
  check(`Lens stores a public page view with its click and the AI channel (got ${lensStart.status})`, lensStart.status === 200
    && sql(`select count(*) from app.lens_view v join app.lens_session s on s.id = v.session_id where v.path = '/stays' and s.channel = 'chatgpt' and v.clicks = 1`) === '1');
  check('Lens refuses a booking page', (await lens({ sid: randomUUID(), pv: randomUUID(), path: '/book/x', start: true })).status === 400);
  check('Lens staff reads need a staff session', (await get('/api/staff/lens?what=lens_overview')).status === 401);
  // node:http, because fetch adds a Sec-Fetch header by itself
  { const as = (ua: string, h: Record<string, string> = {}) => new Promise<{ status: number; cookie: string }>((ok, no) => { httpGet(`${BASE}/boats/no-such-page`, { headers: { 'user-agent': ua, ...h } }, (r) => { r.resume(); ok({ status: r.statusCode ?? 0, cookie: String(r.headers['set-cookie'] ?? '') }); }).on('error', no); });
    const chrome = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/130 Safari/537.36', flood = await Promise.all(Array.from({ length: 80 }, () => as(chrome))), told = flood.find((x) => x.status === 429);
    check('crowd: a program posing as a browser is told to wait; a real browser, an old one on its next try, and Google go on', !!told?.cookie && (await as(chrome, { 'sec-fetch-dest': 'document' })).status === 404 && (await as(chrome, { cookie: told.cookie.split(';')[0]! })).status === 404
      && (await as('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)')).status === 404, String(flood.filter((x) => x.status === 429).length)); }
  check('tick is closed without the secret', (await fetch(`${BASE}/api/tick`, { method: 'POST' })).status === 404);
  const t = await fetch(`${BASE}/api/tick`, { method: 'POST', headers: { authorization: `Bearer ${tick}` } });
  const tickText = await t.text();
  check('tick runs the jobs with the secret', t.status === 200 && (JSON.parse(tickText) as { ran: Array<{ ok: boolean }> }).ran.every((j) => j.ok), tickText.slice(0, 1500));
  check('with no mail provider the outbox waits, nothing is lost', Number(sql(`select count(*) from app.notification_outbox where status = 'queued'`)) >= 3);

  // ---------------------------------------------------------------- acceptance 4: hub SSO with 2FA
  const start = await get('/sso/start?next=/staff/requests');
  const flowCookie = (start.headers.get('set-cookie') ?? '').split(';')[0]!;
  const authorize = await fetch(start.headers.get('location')!, { redirect: 'manual' });
  const cb = await fetch(authorize.headers.get('location')!, { redirect: 'manual', headers: { cookie: flowCookie } });
  const session = (cb.headers.getSetCookie().find((c) => c.startsWith('__Host-boook_staff=')) ?? '').split(';')[0]!;
  check('hub sign-in starts a session and returns to the page asked for', cb.status === 302 && !!session && (cb.headers.get('location') ?? '').endsWith('/staff/requests'), `${cb.status} ${cb.headers.get('location')}`);
  check('a replayed sign-in code is refused', (await fetch(authorize.headers.get('location')!, { redirect: 'manual', headers: { cookie: flowCookie } })).status !== 302);
  check('the staff row carries the mapped role', sql(`select role from app.staff where id = '${adminId}'`) === 'admin');
  const as = (path: string, init: RequestInit = {}) => get(path, { ...init, headers: { cookie: session, ...(init.headers as Record<string, string> | undefined) } });
  const signedRaw = async (method: string, path: string, body?: unknown) => { const text = body === undefined ? '' : JSON.stringify(body); return fetch(BASE + path, { method, body: text || undefined, headers: { 'content-type': 'application/json', ...signRequest({ keyId: key.id, secret: key.secret, method, pathAndQuery: path, body: text }) } }); };
  const bookingId = sql(`select id from app.booking limit 1`), leadId = sql(`select id from app.lead where email = 'olive@example.test'`), listingId = sql(`select id from app.listing where slug = 'smoke-loft-one'`);
  // the crawl as a signed-in admin: every portal page
  for (const p of ['/staff', '/staff/requests', `/staff/requests/${bookingId}`, '/staff/calendar', '/staff/leads', `/staff/leads/${leadId}`, '/staff/phone', '/staff/visitors', '/staff/alerts', '/staff/activity', '/admin/listings', `/admin/listings/${listingId}`, '/admin/listings/new', '/admin/settings', '/admin/seo', '/admin/email', '/admin/staff']) {
    const r = await as(p); const b = await r.text(); check(`portal ${p.replace(/[0-9a-f-]{36}/, ':id')} answers 200`, r.status === 200 && b.includes('<h1'), `got ${r.status}`); }
  for (const p of ['/admin/health', '/staff/bug', '/staff/bug-reports', '/staff/guide', '/staff/academy', '/admin/academy', '/admin/deck']) { const r = await as(p); check(`portal ${p} answers 200`, r.status === 200 && (await r.text()).includes('<h1'), `got ${r.status}`); }
  check('the live stamp is for staff only', (await get('/api/live')).status === 404 && (await as('/api/live')).status === 200);
  // the Live map (REQ-112): a visit with its place, a staff browser and a private page left out, the map for signed-in staff only
  const visit = (body: unknown, headers: Record<string, string> = {}) => fetch(`${BASE}/api/visit`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, 'x-real-ip': '203.0.113.21', 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/130 Safari/537.36', 'cf-ipcountry': 'CA', 'cf-region-code': 'QC', 'cf-ipcity': Buffer.from('Montréal').toString('latin1'), 'cf-iplatitude': '45.5088', 'cf-iplongitude': '-73.5878', ...headers }, body: JSON.stringify(body) });
  const stamp = async () => ((await (await as('/api/live?on=visitors')).json()) as { state: string }).state, before = await stamp();
  await visit({ e: 'page', s: 'smoke-visit-0001', p: '/book' }); await visit({ e: 'page', s: 'smoke-visit-0002', p: '/book' }, { cookie: session }); await visit({ e: 'page', s: 'smoke-visit-0003', p: `/my-request/${'a'.repeat(40)}` });
  check('live map: one visit is kept, with its accent and its rounded place', sql(`select string_agg(session || ' ' || path || ' ' || city || ' ' || lat, ',') from app.visit_live where session like 'smoke-visit-%'`) === 'smoke-visit-0001 /book Montréal 45.51');
  check('live map: a visit refreshes the Visitors page', (await stamp()) !== before);
  const mapRes = await as('/api/staff/live-map');
  check('live map: staff read it, a visitor does not', mapRes.status === 200 && Array.isArray(((await mapRes.json()) as { pins?: unknown[] }).pins) && (await get('/api/staff/live-map')).status === 401);
  const mapNow = (await (await as('/api/staff/live-map?now=1')).json()) as { now?: unknown[]; mark?: string; pins?: unknown[] };
  check('live map: who is on the site now is a small answer of its own', Array.isArray(mapNow.now) && typeof mapNow.mark === 'string' && !mapNow.pins, JSON.stringify(mapNow).slice(0, 200));
  check('live map: its files are served', (await get('/live-map/world.geojson')).status === 200);
  check('the portal reads the kit tokens (no colour typed in the shell)', /var\(--surface\)/.test(await (await as('/staff')).text()));
  // careers: the fixed feed contract; only almash.ca (or the feed host) apply links are used
  const careers = bodies.get('/careers')!;
  check('careers shows Boook roles from the central feed with its apply link', careers.includes('Guest Support Agent') && careers.includes(`/careers/apply?role=guest-support-1`) && !careers.includes('evil.example.test') && !careers.includes('Bad Link Role'));
  // the shared phone line: hidden until the hub provides it, then shown from the hub's value, never typed here
  check('no Call, Text or WhatsApp button before the hub provides the line', !/href="(tel:|sms:|https:\/\/wa\.me)/.test(bodies.get('/contact')! + bodies.get('/book/smoke-loft-one')! + homeHtml));
  feedState.line = '+14165550142';
  sql(`select app.hub_line_set(null)`);
  const pushed = await signedRaw('POST', '/internal/v1/settings/line', { phone_e164: '+14165550142' });
  check('the hub sets the shared line with a signed call', pushed.status === 200 && sql(`select value #>> '{}' from app.setting where key = 'phone_e164'`) === '+14165550142', `got ${pushed.status}`);
  check('an unsigned call cannot set the line', (await fetch(`${BASE}/internal/v1/settings/line`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE }, body: '{"phone_e164":"+14165550199"}' })).status === 401);
  // a text STOP also stops marketing email (REQ-132): the hub posts the whole list
  const stops = await signedRaw('POST', '/internal/v1/comms/stops', { numbers: ['+14165550163'] });
  check('the hub sets the STOP list with a signed call', stops.status === 200 && sql(`select count(*) from app.text_stop where phone_key = '4165550163'`) === '1' && sql(`select app.text_stops_known()`) === 't', `got ${stops.status}`);
  check('a list that is not clean changes nothing', (await signedRaw('POST', '/internal/v1/comms/stops', { numbers: ['416-555-0164'] })).status === 400 && sql(`select count(*) from app.text_stop`) === '1');
  await new Promise((r) => setTimeout(r, 31_000));   // the settings copy is kept 30 seconds
  const contactNow = await (await get('/contact')).text();
  check('Call and Text appear once the hub provides the line, WhatsApp stays hidden until an Admin turns it on (0297)', contactNow.includes('href="tel:+14165550142"') && contactNow.includes('href="sms:+14165550142"') && !contactNow.includes('https://wa.me/'));
  const scripts = await signedRaw('GET', '/internal/v1/call-scripts'); const sj = await scripts.json() as { data?: { brand: string; situations: Array<{ steps: string[] }>; faq: Array<{ a: string }> } };
  check('the hub call pop-up reads the Boook tab scripts with tokens filled', scripts.status === 200 && sj.data?.brand === 'boook' && sj.data.situations.length === 6 && !JSON.stringify(sj.data).includes('{{'), JSON.stringify(sj).slice(0, 160));
  // break-glass: refused while the hub is up
  const bg = await fetch(`${BASE}/break-glass/sign-in`, { method: 'POST', redirect: 'manual', headers: { origin: BASE, 'content-type': 'application/x-www-form-urlencoded', 'x-real-ip': '203.0.113.20' }, body: 'password=whatever&code=123456' });
  check('break-glass is refused while the hub works', bg.status === 303 && decodeURIComponent(bg.headers.get('location') ?? '').includes('hub is working') && !bg.headers.get('set-cookie'));
  check('the break-glass page is private', ((await get('/break-glass')).headers.get('x-robots-tag') ?? '').includes('noindex'));
  const queue = await (await as('/staff/requests')).text();
  check('staff see the request in the queue', queue.includes(rj.number!));
  // acceptance 2: a manual block over the request shows the conflict on the calendar and on the request
  sql(`select app.door('${adminId}', 'aal2', 'staff_do', 'block_add', '{"listing_id":"${listingId}","from":"${future(12)}","to":"${future(15)}","reason":"Deep clean"}')`);
  check('the request page shows the clash plainly', /These dates clash[\s\S]*Deep clean/.test(await (await as(`/staff/requests/${bookingId}`)).text()));
  check('the calendar shows the clash in words', /\(clash\)/.test(await (await as('/staff/calendar')).text()));
  check('the queue flags the request', /Dates clash/.test(await (await as('/staff/requests')).text()));
  // revoked session ends access at once
  const sid = JSON.parse(Buffer.from(session.split('=')[1]!.split('.')[0]!, 'base64url').toString()).sid as string;

  // ---------------------------------------------------------------- the hub contract
  const actor = (role: string) => hub.actor({ aud: 'boook', staffId: adminId, role });
  const conf = await runConformance({ base: BASE, key, otherKey: other, actors: { money: await actor('finance'), noMoney: await actor('sales') } });
  for (const c of conf) check(`contract: ${c.name}`, c.ok, c.detail);
  const signed = async (method: string, path: string, body?: unknown, extra: Record<string, string> = {}) => {
    const text = body === undefined ? '' : JSON.stringify(body); const a = await actor('admin');
    return fetch(BASE + path, { method, body: text || undefined, headers: { 'content-type': 'application/json', 'x-almash-actor': a, ...signRequest({ keyId: key.id, secret: key.secret, method, pathAndQuery: path, body: text, actor: a }), ...extra } });
  };
  check('live map: the hub reads it', Array.isArray(((await (await signed('GET', '/internal/v1/live-map')).json()) as { data?: { pins?: unknown[] } }).data?.pins));
  const orders = await (await signed('GET', '/internal/v1/orders')).json() as { data: Array<{ kind: string; status_group: string; number: string }> };
  check('contract: the stay request is an order of kind booking, group new', orders.data.some((o) => o.kind === 'booking' && o.status_group === 'new' && o.number === rj.number));
  const lookup = await signed('GET', `/internal/v1/customers/lookup?phone=${encodeURIComponent('+14165550100')}`); const lj = await lookup.json() as { data?: { open_orders: number; open_items: unknown[]; consent: { email: string } } };
  check('shared line: a guest number matches the Boook record with its open items', lookup.status === 200 && lj.data?.open_orders === 1 && lj.data.open_items.length === 1 && lj.data.consent.email === 'granted', JSON.stringify(lj).slice(0, 200));
  check('shared line: an unknown number is 404', (await signed('GET', `/internal/v1/customers/lookup?phone=${encodeURIComponent('+15550199')}`)).status === 404);
  const idem = randomUUID();
  const act = await signed('POST', '/internal/v1/actions', { action: 'order.note', target: { kind: 'order', id: bookingId }, params: { text: 'Called the guest' } }, { 'idempotency-key': idem });
  const act2 = await signed('POST', '/internal/v1/actions', { action: 'order.note', target: { kind: 'order', id: bookingId }, params: { text: 'Called the guest' } }, { 'idempotency-key': idem });
  check('hub action runs once per idempotency key and is audited via hub', act.status === 200 && act2.status === 200 && sql(`select count(*) from app.booking_note where body = 'Called the guest'`) === '1' && sql(`select count(*) from app.audit_log where detail ->> 'via' = 'hub'`) === '1', `${act.status} ${act2.status}`);
  check('an unknown hub action is not supported', (await signed('POST', '/internal/v1/actions', { action: 'price.set', target: { kind: 'x', id: 'x' } }, { 'idempotency-key': randomUUID() })).status === 404);
  // unassigned lead alert (acceptance 4)
  sql(`update app.lead set created_at = now() - interval '30 minutes' where email = 'pat@example.test'`);
  await fetch(`${BASE}/api/tick`, { method: 'POST', headers: { authorization: `Bearer ${tick}` } });
  check('an unassigned lead raises an alert', Number(sql(`select count(*) from app.alert where code = 'lead_unassigned'`)) >= 1);
  // one-click unsubscribe (acceptance 4)
  const { createHmac } = await import('node:crypto');
  const token = createHmac('sha256', link).update('unsubscribe|gina@example.test').digest('base64url');
  check('one-click unsubscribe withdraws consent for Boook', (await fetch(`${BASE}/api/unsubscribe?e=gina%40example.test&t=${token}`, { method: 'POST' })).status === 200 && sql(`select app.may_market('gina@example.test')`) === 'f');
  check('a forged unsubscribe link is refused', (await fetch(`${BASE}/api/unsubscribe?e=olive%40example.test&t=${token}`, { method: 'POST' })).status === 400);

  // ---------------------------------------------------------------- R2 acceptance 1: offer, sign, pay, confirmed, on the calendar and the iCal export
  const runTick = async (...jobs: string[]) => { for (const j of jobs) await fetch(`${BASE}/api/tick?job=${j}`, { method: 'POST', headers: { authorization: `Bearer ${tick}` } }); };
  const door = (role: 'staff_do' | 'admin_do', name: string, p: unknown) => JSON.parse(sql(`select app.door('${adminId}', 'aal2', '${role}', '${name}', '${JSON.stringify(p).replace(/'/g, "''")}')`)) as Record<string, string>;
  sql(`update app.listing set cleaning_fee_cents = 5000, access_code = '7788#', access_notes = 'Side door' where slug = 'smoke-loft-one'`);
  sql(`delete from app.calendar_block where reason = 'Deep clean'`);
  const qr = await get(`/api/quote?listing=smoke-loft-one&check_in=${future(10)}&check_out=${future(13)}&guests=2`); const qj = await qr.json() as { total_cents: number; lines: Array<{ code: string; amount_cents: number }> };
  const expectTotal = 60000 + 5000 + Math.round(60000 * 0.06) + Math.round(65000 * 0.13);
  check('the form shows the real price: nights, cleaning fee and each tax to the cent', qr.status === 200 && qj.total_cents === expectTotal && qj.lines.some((l) => l.code === 'tax_mat' && l.amount_cents === 3600) && qj.lines.some((l) => l.code === 'tax_hst' && l.amount_cents === 8450), JSON.stringify(qj).slice(0, 200));
  const offer = door('staff_do', 'offer_send', { id: bookingId, message: 'Welcome to the loft' });
  const offerPage = await (await get(`/offer/${offer.offer_token}`)).text();
  check('the offer page shows the price, the agreement and one form to sign and pay', offerPage.includes('Sign and pay') && offerPage.includes('Stay agreement and house rules') && offerPage.includes('Municipal accommodation tax') && offerPage.includes('Welcome to the loft'));
  check('the offer page has no address and no access code', !/Hidden Mews|7788#|Side door/.test(offerPage) && /<meta name="robots" content="noindex/.test(offerPage));
  check('a made-up offer link answers 404', await is404(await get(`/offer/${'b'.repeat(64)}`)));
  sql(`select app.offer_sign('${offer.offer_token}', 'Gina Guest', true, 'smoke', '${GINA_SIGNATURE}')`);
  const pay = JSON.parse(sql(`select app.payment_start('${offer.offer_token}')`)) as { payment_id: string; amount_cents: number };
  sql(`select app.payment_ref_set('${pay.payment_id}', 'cs_smoke_1', 'fake')`);
  const { signTestWebhook } = await import('@almash/kit/src/payments/stripe.ts');
  const evt = JSON.stringify({ id: 'evt_smoke_1', type: 'checkout.session.completed', data: { object: { id: 'cs_smoke_1', payment_status: 'paid', client_reference_id: pay.payment_id, payment_intent: 'pi_smoke_1', customer: 'cus_smoke_1', metadata: { payment_id: pay.payment_id } } } });
  const hook = (body: string, sig: string) => fetch(`${BASE}/api/webhooks/stripe`, { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': sig }, body });
  check('an unsigned payment event is refused', (await hook(evt, 't=1,v1=bad')).status === 400 && sql(`select status from app.booking where id = '${bookingId}'`) === 'accepted');
  const sigHeader = signTestWebhook(stripeSecret, evt) as unknown as string;
  const okHook = await hook(evt, sigHeader); await hook(evt, sigHeader);
  check('a signed payment event confirms the signed stay, once', okHook.status === 200 && sql(`select status from app.booking where id = '${bookingId}'`) === 'confirmed' && sql(`select count(*) from app.payment where booking_id = '${bookingId}' and status = 'succeeded'`) === '1', `${okHook.status}`);
  check('the receipt and the confirmation are queued in the BOOOK theme, once each', sql(`select count(*) from app.notification_outbox where to_address = 'gina@example.test' and (subject like 'Receipt for%' or subject like 'Your stay is confirmed%') and html like '%#C9A84C%'`) === '2');
  check('the confirmed nights show as taken on the public page', sql(`select app.listing_page('smoke-loft-one') -> 'taken'`).includes(future(10)));
  const icalToken = sql(`select ical_token from app.listing where slug = 'smoke-loft-one'`);
  const ics = await get(`/api/ical/${icalToken}.ics`); const icsText = await ics.text();
  check('the nights are on the iCal export within the same minute, with no name', ics.status === 200 && icsText.includes(`DTSTART;VALUE=DATE:${future(10).replace(/-/g, '')}`) && icsText.includes('SUMMARY:Reserved') && !/Gina|Hidden Mews/.test(icsText));
  check('a made-up calendar address answers 404', (await get(`/api/ical/${'c'.repeat(64)}.ics`)).status === 404);
  // acceptance 5 over HTTP: the guest's account shows no address before the window, and shows it inside the window
  const linkTok = (JSON.parse(sql(`select app.account_link_start('gina@example.test')`)) as { token: string }).token;
  const linkRes = await get(`/account-link/${linkTok}`);
  const guestCookie = (linkRes.headers.getSetCookie().find((c) => c.startsWith('__Host-boook_guest=')) ?? '').split(';')[0]!;
  check('the emailed link signs the guest in once', linkRes.status === 303 && !!guestCookie && (await get(`/account-link/${linkTok}`)).headers.getSetCookie().length === 0);
  // the Almash login (REQ-114), signed out before: to the hub and back with a code, once, into the account of the proven address
  const signInHtml = await (await get('/account/sign-in?next=/account&almash=no_account')).text();
  check('the sign-in page offers the Almash login and says why it was refused', signInHtml.includes('data-testid="almash-sign-in"') && signInHtml.includes('There is no account here for that email address yet.'));
  const viaHub = async () => { const s = await get('/account/almash/start?next=/account'); const back = new URL((await fetch(s.headers.get('location')!, { redirect: 'manual' })).headers.get('location')!); return { path: back.pathname + back.search, cookie: (s.headers.getSetCookie()[0] ?? '').split(';')[0]! }; };
  const hubWay = await viaHub(), viaHubRes = await get(hubWay.path, { headers: { cookie: hubWay.cookie } });
  const almashCookie = (viaHubRes.headers.getSetCookie().find((c) => c.startsWith('__Host-boook_guest=')) ?? '').split(';')[0]!;
  check('the Almash login opens the account of the proven address', viaHubRes.status === 303 && viaHubRes.headers.get('location') === '/account' && (await (await get('/account', { headers: { cookie: almashCookie } })).text()).includes(rj.number!), `${viaHubRes.status} ${viaHubRes.headers.get('location')}`);
  const twice = await get(hubWay.path, { headers: { cookie: hubWay.cookie } });
  check('the same answer does not work twice, nor in another browser', twice.headers.get('location') === '/account/sign-in?almash=expired' && twice.headers.getSetCookie().every((c) => !c.startsWith('__Host-boook_guest=')) && (await get((await viaHub()).path)).headers.get('location') === '/account/sign-in?almash=expired');
  // an owner with payout details on file keeps the emailed link
  const gina = sql(`insert into app.owner (customer_id) select id from app.customer where email = 'gina@example.test' and deleted_at is null returning id`);
  sql(`insert into app.connect_account (party_id, account_id) values ('${gina}', 'acct_made_up_smoke')`);
  const ownerWay = await viaHub(), ownerRes = await get(ownerWay.path, { headers: { cookie: ownerWay.cookie } });
  sql(`delete from app.connect_account where party_id = '${gina}'`); sql(`delete from app.owner where id = '${gina}'`);
  check('an owner with payout details is sent to the emailed link, signed out, with the reason', ownerRes.headers.get('location') === '/account/sign-in?next=/owner&almash=own_way_in' && ownerRes.headers.getSetCookie().every((c) => !c.startsWith('__Host-boook_guest=')) && (await (await get(ownerRes.headers.get('location')!)).text()).includes('Your owner account has payout details on file'), String(ownerRes.headers.get('location')));
  const asGuest = (path: string) => get(path, { headers: { cookie: guestCookie } });
  check('the account sends a visitor to sign-in', await redirectsTo(await get('/account'), '/account/sign-in'));
  const acct = await (await asGuest('/account')).text(); const stayHtml = await (await asGuest(`/account/stays/${rj.number}`)).text();
  check('the guest sees the stay, the receipt and the signed agreement', acct.includes(rj.number!) && stayHtml.includes('Your signed agreement') && stayHtml.includes('Download my receipt'));
  const signedPdf = Buffer.from(await (await asGuest(`/account/stays/${rj.number}/agreement`)).arrayBuffer());
  check('the guest sees the signature they drew on the stay page and in the agreement PDF (0279)', stayHtml.includes(GINA_SIGNATURE) && stayHtml.includes('Signature of Gina Guest') && signedPdf.includes('/Subtype /Image'));
  check('before the check-in window the account shows no address and no code', !/Hidden Mews|7788#|Side door/.test(stayHtml) && stayHtml.includes('appear here and arrive by email'));
  sql(`update app.setting set value = '2400' where key in ('address_reveal_hours', 'deposit_hold_hours')`);
  // the R3 guest ID step is tested in db/tests/10_r3_operations.sql; this release 2 check reads the window alone
  sql(`update app.setting set value = 'false' where key = 'guest_id_required'`);
  const stayOpen = await (await asGuest(`/account/stays/${rj.number}`)).text();
  check('inside the window the signed, paid guest reads the address and the code', stayOpen.includes('77 Hidden Mews Unit 9') && stayOpen.includes('7788#'));
  check('a visitor without the session cannot open the stay', await redirectsTo(await get(`/account/stays/${rj.number}`), '/account/sign-in'));
  // acceptance 4: the hold is placed by the tick, is not revenue, and Finance releases it
  await runTick('stays', 'deposits');
  check('the tick places the damage deposit hold', sql(`select status || ':' || amount_cents from app.payment where booking_id = '${bookingId}' and kind = 'deposit_hold'`) === 'held:50000');
  check('the tick emails the check-in details once', sql(`select count(*) from app.notification_outbox where to_address = 'gina@example.test' and subject like 'How to get in%' and html like '%7788#%'`) === '1');
  const money = await (await signed('GET', `/internal/v1/money/summary?from=${future(-1)}&to=${future(1)}`)).json() as { data: { gross_cents: number } };
  check('the hub sees the money received and never the hold', money.data.gross_cents === expectTotal, JSON.stringify(money).slice(0, 160));
  const paidOrder = await (await signed('GET', `/internal/v1/orders/${bookingId}`)).json() as { data: { paid_cents: number; status_group: string } };
  check('the hub order is active and paid', paidOrder.data.paid_cents === expectTotal && paidOrder.data.status_group === 'active');
  for (const p of ['/staff/now', '/staff/money', '/staff/requests/new', '/admin/taxes', `/staff/requests/${bookingId}`, `/admin/listings/${listingId}`]) { const r = await as(p); const b = await r.text(); check(`portal ${p.replace(/[0-9a-f-]{36}/, ':id')} answers 200`, r.status === 200 && b.includes('<h1'), `got ${r.status}`); }
  check('the stay page shows the hold and the signature', /Deposit hold[\s\S]*Release the hold/.test(await (await as(`/staff/requests/${bookingId}`)).text()));
  // acceptance 2: a listing site feed blocks nights; a failing feed alerts and emails
  feedState.ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'UID:air-1', `DTSTART;VALUE=DATE:${future(30).replace(/-/g, '')}`, `DTEND;VALUE=DATE:${future(33).replace(/-/g, '')}`, 'SUMMARY:Reserved', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const feedRow = door('staff_do', 'feed_add', { listing_id: listingId, name: 'Airbnb', url: `https://localhost:${FEED_PORT}/feed.ics` });
  await runTick('feeds');
  check('a booking on the listing site feed blocks the nights here', sql(`select count(*) from app.calendar_block where feed_id = '${feedRow.id}' and start_date = '${future(30)}'`) === '1' && !((await (await get(`/api/quote?listing=smoke-loft-one&check_in=${future(31)}&check_out=${future(32)}&guests=1`)).json()) as { free: boolean }).free);
  check('the feed block is not echoed in our own export', !(await (await get(`/api/ical/${icalToken}.ics`)).text()).includes(future(30).replace(/-/g, '')));
  feedState.ics = '<html>Please sign in</html>';
  for (let i = 0; i < 3; i++) { sql(`update app.calendar_feed set last_try_at = null`); await runTick('feeds'); }
  check('a failing feed keeps the last good blocks, alerts and emails staff', sql(`select count(*) from app.calendar_block where feed_id = '${feedRow.id}'`) === '1' && Number(sql(`select count(*) from app.alert where code = 'feed_failing'`)) >= 1
    && Number(sql(`select count(*) from app.notification_outbox where subject = 'Airbnb calendar is not updating' and category = 'staff'`)) >= 1);
  sql(`update app.calendar_feed set active = false`);
  // ---------------------------------------------------------------- R4: property owners, statements, payouts, partners
  for (const p of ['/list-your-property', '/partners', '/owners/guide', '/partners/guide']) { const r = await get(p); const b = await r.text(); check(`public ${p} answers 200 with one h1`, r.status === 200 && (b.match(/<h1[\s>]/g) ?? []).length === 1, `got ${r.status}`); }
  const sm = await (await get('/sitemap.xml')).text();
  check('the owner and partner pages are in the sitemap', ['/list-your-property', '/partners', '/owners/guide', '/partners/guide'].every((p) => sm.includes(`${BASE}${p}<`)));
  check('owner and partner portals are closed to robots', /Disallow: \/owner/.test(await (await get('/robots.txt')).text()));
  const oa = await post({ form: 'owner_application', name: 'Olga Owner', email: 'olga.owner@example.test', phone: '(416) 555-0144', message: 'Two bedroom condo', detail: { city: 'Toronto', properties: '1' } }, { 'x-real-ip': '203.0.113.44' });
  const oaj = await oa.json() as { ok?: boolean; error?: string };
  check('an owner application is accepted and lands as a lead for Sales', oa.status === 200 && oaj.ok === true && sql(`select count(*) from app.lead where form = 'owner_application' and email = 'olga.owner@example.test'`) === '1', JSON.stringify(oaj));
  check('the applicant gets a branded email', sql(`select count(*) from app.notification_outbox where to_address = 'olga.owner@example.test' and subject = 'We have your property owner application' and html like '%#C9A84C%'`) === '1');
  const leadOwner = sql(`select id from app.lead where form = 'owner_application' limit 1`);
  const own = door('staff_do', 'owner_approve', { lead_id: leadOwner });
  const ownLink = await get(`/account-link/${own.token}?next=/owner`);
  const ownerCookie = (ownLink.headers.getSetCookie().find((c) => c.startsWith('__Host-boook_guest=')) ?? '').split(';')[0]!;
  check('the welcome link signs the owner in and opens the owner account', ownLink.status === 303 && (ownLink.headers.get('location') ?? '').endsWith('/owner') && !!ownerCookie, `${ownLink.status} ${ownLink.headers.get('location')}`);
  const asOwner = (path: string, init: RequestInit = {}) => get(path, { ...init, headers: { cookie: ownerCookie, ...(init.headers as Record<string, string> | undefined) } });
  const ownHome = await asOwner('/owner'); const ownHomeHtml = await ownHome.text();
  check('the owner home shows what to do first', ownHome.status === 200 && ownHomeHtml.includes('Add your first property') && ownHomeHtml.includes('Set up payouts'));
  check('a guest who is not an owner is sent to the not-yet page', await redirectsTo(await asGuest('/owner'), '/owner/not-yet'));
  check('a visitor is sent to sign in', await redirectsTo(await get('/owner'), '/account/sign-in'));
  const ownerSession = ownerCookie.split('=')[1]!;
  const prop = JSON.parse(sql(`select app.owner_property_add('${ownerSession}', '{"address":"5 Smoke Owner Lane Unit 2","city_id":"toronto","property_type":"condo"}')`)) as { id: string };
  sql(`select app.owner_property_save('${ownerSession}', '{"id":"${prop.id}","title":"Smoke Owner Condo","description":"A bright two bedroom condo with a long view of the lake, a full kitchen and a quiet desk.","bedrooms":"2","beds":"2","baths":"1","max_guests":"4","price":"210"}')`);
  // a real picture: the app and the look on a Simulator show these (REQ-120)
  const jpg = new Uint8Array(readFileSync(new URL('../fixtures/photo.jpg', import.meta.url)));
  const fd = new FormData(); fd.set('listing_id', prop.id); for (let i = 0; i < 5; i++) fd.append('photos', new Blob([jpg], { type: 'image/jpeg' }), `p${i}.jpg`);
  const up = await fetch(`${BASE}/api/owner/photo`, { method: 'POST', redirect: 'manual', headers: { cookie: ownerCookie, origin: BASE }, body: fd });
  check('the owner uploads photos: checked by their bytes and stored', up.status === 303 && (up.headers.get('location') ?? '').includes('ok=1') && sql(`select count(*) from app.listing_photo where listing_id = '${prop.id}'`) === '5', up.headers.get('location') ?? '');
  const photoId = sql(`select id from app.listing_photo where listing_id = '${prop.id}' order by sort limit 1`);
  check('a draft photo is private: 404 to a visitor, shown to its owner', (await get(`/api/photos/${photoId}`)).status === 404 && (await asOwner(`/api/photos/${photoId}`)).status === 200);
  const fake = new FormData(); fake.set('listing_id', prop.id); fake.append('photos', new Blob([new TextEncoder().encode('<svg onload=alert(1)>')], { type: 'image/jpeg' }), 'x.jpg');
  check('a file that is not a photo is refused', ((await fetch(`${BASE}/api/owner/photo`, { method: 'POST', redirect: 'manual', headers: { cookie: ownerCookie, origin: BASE }, body: fake })).headers.get('location') ?? '').includes('error='));
  sql(`select app.owner_property_submit('${ownerSession}', '{"id":"${prop.id}"}')`);
  const ag = door('staff_do', 'agreement_send', { owner_id: own.id, listing_id: prop.id });
  const agPage = await (await asOwner(`/owner/agreements/${ag.token}`)).text();
  check('the owner reads the agreement with their address and fee, and a form to sign', agPage.includes('5 Smoke Owner Lane Unit 2') && agPage.includes('Sign the agreement') && /35% of the nightly revenue/.test(agPage));
  sql(`select app.owner_agreement_sign('${ownerSession}', '${ag.token}', 'Olga Owner', true, (select document_sha256 from app.party_agreement where token = '${ag.token}'), 'smoke', 'data:image/png;base64,' || repeat('A', 300))`);
  door('staff_do', 'listing_review', { id: prop.id, decision: 'publish' });
  check('published: the property page and its photos are public', (await get(`/book/${sql(`select slug from app.listing where id = '${prop.id}'`)}`)).status === 200 && (await get(`/api/photos/${photoId}`)).status === 200);
  await runTick('notices');
  // two agreements: the one for every property sent at approval (0048) and the one for this property sent above
  check('owner notices are emailed in the BOOOK theme by the tick', sql(`select count(*) from app.notification_outbox where to_address = 'olga.owner@example.test' and subject in ('Your management agreement is ready to sign', 'Smoke Owner Condo is live on BOOOK') and html like '%#C9A84C%'`) === '3');
  for (const p of ['/owner/stays', '/owner/statements', '/owner/payouts', '/owner/documents', '/owner/updates', '/owner/profile', `/owner/properties/${prop.id}`, '/owner/properties/new']) {
    const r = await asOwner(p); const b = await r.text(); check(`owner ${p.replace(/[0-9a-f-]{36}/, ':id')} answers 200`, r.status === 200 && b.includes('<h1'), `got ${r.status}`);
  }
  check('owner pages are noindex', /noindex/.test(await (await asOwner('/owner/stays')).text()));
  // partners: the key link page, the referral link and the attribution
  const par = door('staff_do', 'partner_add', { name: 'Paula Partner', email: 'paula.partner@example.test', kind: 'agent' });
  const portal = await get(`/partners/portal/${par.id}/${par.key}`); const portalHtml = await portal.text();
  check('the partner page opens with the key and shows the link and the agreement', portal.status === 200 && portalHtml.includes(`/r/${par.code}`) && portalHtml.includes('Sign the agreement'));
  check('a wrong key answers 404', await is404(await get(`/partners/portal/${par.id}/${'d'.repeat(64)}`)));
  const refRes = await get(`/r/${par.code}?to=/book`);
  const refCookie = (refRes.headers.getSetCookie().find((c) => c.startsWith('__boook_ref=')) ?? '').split(';')[0]!;
  check('the referral link keeps the code on the device and lands on the page', refRes.status === 302 && refRes.headers.get('location') === '/book' && refCookie === `__boook_ref=${par.code}`);
  check('an unknown code keeps nothing', (await get('/r/nosuchcode1')).headers.getSetCookie().length === 0);
  const refReq = await (await post({ form: 'stay_request', listing: 'smoke-loft-three', check_in: future(80), check_out: future(82), guests: 1, name: 'Rex Referred', email: 'rex.referred@example.test' }, { cookie: refCookie, 'x-real-ip': '203.0.113.45' })).json() as { number?: string };
  check('a request through the link carries the partner', sql(`select partner_id from app.booking where number = '${refReq.number}'`) === par.id);
  for (const p of ['/staff/owners', `/staff/owners/${own.id}`, `/staff/owners/listing/${prop.id}`, '/staff/statements', '/staff/payouts', '/staff/expenses', '/staff/partners', '/staff/approvals']) {
    const r = await as(p); const b = await r.text(); check(`portal ${p.replace(/[0-9a-f-]{36}/, ':id')} answers 200`, r.status === 200 && b.includes('<h1'), `got ${r.status}`);
  }
  // REQ-112: your own pay statement downloads as a PDF; a stranger is sent to sign-in and an unknown id is not found
  const stubId = sql(`with r as (insert into app.payroll_run (period_start, period_end, status) values (current_date - 14, current_date - 1, 'approved') returning id) insert into app.payroll_line (run_id, staff_id, salary_cents, total_cents) select id, '${adminId}', 100000, 100000 from r returning id`);
  const stubPdf = await as(`/api/staff/pay-statement/${stubId}`);
  check('a pay statement downloads as a PDF', stubPdf.status === 200 && stubPdf.headers.get('content-type') === 'application/pdf' && Buffer.from(await stubPdf.arrayBuffer()).subarray(0, 5).toString() === '%PDF-', `got ${stubPdf.status}`);
  check('the pay page links the statement', (await (await as('/staff/pay')).text()).includes(`/api/staff/pay-statement/${stubId}`));
  check('a stranger gets no statement and an unknown one is not found', (await get(`/api/staff/pay-statement/${stubId}`)).status === 303 && (await as(`/api/staff/pay-statement/${randomUUID()}`)).status === 404);
  const ownersHtml = await (await as(`/staff/owners/${own.id}`)).text();
  check('staff see the owner, the property and the signed agreement', ownersHtml.includes('Smoke Owner Condo') && ownersHtml.includes('Olga Owner'));
  const guestUpdates = await asGuest('/account/updates');
  check('the guest account keeps its updates', guestUpdates.status === 200 && (await guestUpdates.text()).includes('Your stay at Smoke Loft One is confirmed'));
  const ticked = await (await fetch(`${BASE}/api/tick?job=texts`, { method: 'POST', headers: { authorization: `Bearer ${tick}` } })).json() as { ran: Array<{ name: string; ok: boolean }> };
  check('the texts job runs', ticked.ran.some((j) => j.name === 'texts' && j.ok));
  const tickMoney = await (await fetch(`${BASE}/api/tick?job=owner-money`, { method: 'POST', headers: { authorization: `Bearer ${tick}` } })).json() as { ran: Array<{ name: string; ok: boolean; error?: string }> };
  check('the statements and payouts jobs run', tickMoney.ran.every((j) => j.ok) && (await (await fetch(`${BASE}/api/tick?job=payouts`, { method: 'POST', headers: { authorization: `Bearer ${tick}` } })).json() as { ran: Array<{ ok: boolean }> }).ran.every((j) => j.ok), JSON.stringify(tickMoney));

  // ---------------------------------------------------------------- R3 leftovers: problems, chat, reviews, maintenance
  const stayNow = await (await asGuest(`/account/stays/${rj.number}`)).text();
  check('the stay page offers Report a problem and Messages', stayNow.includes('Report a problem') && stayNow.includes('Send the report') && stayNow.includes('Messages'));
  const ifd = new FormData(); ifd.set('number', rj.number!); ifd.set('category', 'wifi'); ifd.set('body', 'The wifi password on the card does not work.'); ifd.append('photos', new Blob([jpg], { type: 'image/jpeg' }), 'wifi.jpg');
  const rep = await fetch(`${BASE}/api/account/issue`, { method: 'POST', redirect: 'manual', headers: { cookie: guestCookie, origin: BASE }, body: ifd });
  check('a guest reports a problem with a photo from the stay page', rep.status === 303 && (rep.headers.get('location') ?? '').includes('reported=1') && sql(`select count(*) from app.stay_file where kind = 'issue_photo'`) === '1', rep.headers.get('location') ?? '');
  check('a visitor who is not signed in cannot report a problem', ((await fetch(`${BASE}/api/account/issue`, { method: 'POST', redirect: 'manual', headers: { origin: BASE }, body: ifd })).headers.get('location') ?? '').includes('/account/sign-in'));
  const issueId = sql(`select id from app.stay_issue order by created_at desc limit 1`);
  door('staff_do', 'issue_update', { id: issueId, status: 'resolved', reply: 'The new password is on the fridge. Sorry about that.' });
  check('the guest reads the answer on the stay page', (await (await asGuest(`/account/stays/${rj.number}`)).text()).includes('The new password is on the fridge'));
  const chat1 = await fetch(`${BASE}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, 'x-real-ip': '203.0.113.61' }, body: JSON.stringify({ body: 'Do you take pets?', name: 'Vic', page: '/book' }) });
  const chatCookie = (chat1.headers.getSetCookie().find((c) => c.startsWith('bk_chat=')) ?? '').split(';')[0]!;
  const chatJ = await chat1.json() as { messages: Array<{ body: string; author: string }> };
  check('the site chat takes a visitor message and keeps it on the device', chat1.status === 200 && !!chatCookie && chatJ.messages.length === 2 && sql(`select count(*) from app.chat_thread where visitor_key is not null`) === '1');
  check('a common question gets its quick answer at once and nobody is alerted', chatJ.messages[1]?.author === 'system' && chatJ.messages[1].body.includes('house rules') && sql(`select count(*) from app.chat_thread where visitor_key is not null and status = 'waiting'`) === '0');
  const thread = sql(`select id from app.chat_thread where visitor_key is not null`);
  door('staff_do', 'chat_reply', { id: thread, body: 'Small pets are welcome at most places.' });
  const chatBack = await (await get('/api/chat', { headers: { cookie: chatCookie } })).json() as { messages: Array<{ author: string }> };
  check('the visitor reads the staff reply in the chat box', chatBack.messages.length === 3 && chatBack.messages[2]!.author === 'staff');
  // ---- saved places, "Tell me when these dates open" and the header search (0142)
  const postJson = (path: string, body: unknown, cookie = '') => fetch(`${BASE}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, 'x-real-ip': '203.0.113.62', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
  const savedPage = await get('/saved?s=smoke-loft-one,smoke-loft-two'), savedHtml = await savedPage.text();
  check('saved places: a shared list compares the places and is not indexed', savedPage.status === 200 && /noindex/.test(savedHtml + savedPage.headers.get('x-robots-tag')) && savedHtml.includes('Compare the places') && savedHtml.includes('/book/smoke-loft-two'));
  check('saved places: a visitor keeps the list in the browser, a signed-in guest on the account', ((await (await postJson('/api/saved', { add: ['smoke-loft-one'] })).json()) as { account: boolean }).account === false && ((await (await postJson('/api/saved', { add: ['smoke-loft-one'] }, guestCookie)).json()) as { slugs: string[] }).slugs.includes('smoke-loft-one') && sql(`select count(*) from app.saved_place`) === '1');
  const far = (n: number) => sql(`select current_date + ${n}`);
  sql(`insert into app.calendar_block (listing_id, start_date, end_date, reason) select id, current_date + 300, current_date + 310, 'smoke' from app.listing where slug = 'smoke-loft-two'`);
  check('dates open: available nights are refused, taken nights are kept', (await postJson('/api/date-watch', { listing: 'smoke-loft-two', check_in: far(330), check_out: far(333), email: 'waiter@example.test' })).status === 422 && (await postJson('/api/date-watch', { listing: 'smoke-loft-two', check_in: far(302), check_out: far(305), email: 'waiter@example.test' })).status === 200);
  check('dates open: the one list leaves the taken place out', !(await (await get(`/book?from=${far(302)}&to=${far(305)}`)).text()).includes('href="/book/smoke-loft-two?'));
  const appGet = async (path: string) => ((await (await fetch(`${BASE}/api/m/v1${path}`, { headers: { 'x-boook-build': '99' } })).json()) as { ok: boolean; data: Record<string, unknown> }).data;
  const appPlace = await appGet('/book/smoke-loft-two') as { images: string[]; similar: unknown[]; cancel: string };
  check('phone app: a place has whole photo addresses, similar places and the cancel words', appPlace.images.every((u) => u.startsWith('http')) && appPlace.similar.length > 0 && appPlace.cancel.length > 0);
  check('phone app: saved cards, taken places and the account rule', ((await appGet('/saved?s=smoke-loft-one,nope')).cards as unknown[]).length === 1 && !((await appGet(`/book?type=stay&from=${far(302)}&to=${far(305)}`)).cards as Array<{ slug: string }>).some((c) => c.slug === 'smoke-loft-two') && (await postJson('/api/m/v1/saved', { add: ['smoke-loft-one'] })).status === 401);
  sql(`delete from app.calendar_block where reason = 'smoke'`);
  const dueWait = JSON.parse(sql(`select app.date_watch_due(50)`)) as Array<{ email: string; token: string }>;
  const stopped = await fetch(`${BASE}/api/date-watch/stop?t=${dueWait[0]?.token}`, { redirect: 'manual' });
  const pressed = await fetch(`${BASE}/api/date-watch/stop?t=${dueWait[0]?.token}`, { method: 'POST', redirect: 'manual', headers: { origin: BASE }, body: new URLSearchParams({ page: '1' }) });
  check('a stop link only asks when it is opened; its button stops the alerts', stopped.status === 303 && (stopped.headers.get('location') ?? '').includes('/unsubscribe?ask=dates&t=') && pressed.status === 303 && (pressed.headers.get('location') ?? '').endsWith('done=dates'));
  check('dates open: the freed nights are due once', dueWait.length === 1 && dueWait[0]!.email === 'waiter@example.test' && sql(`select jsonb_array_length(app.date_watch_due(50))`) === '0');
  const found = ((await (await get('/api/search/index')).json()) as { items: Array<{ h: string; g: string }> }).items;
  check('header search: listings, pages, questions and places are in it', ['places', 'pages', 'areas', 'guides', 'help'].every((g) => found.some((i) => i.g === g)) && found.some((i) => i.h === '/book/smoke-loft-one'));
  check('another device does not see that chat', ((await (await get('/api/chat')).json()) as { messages: unknown[] }).messages.length === 0);
  door('staff_do', 'review_add', { listing_id: listingId, source: 'google', rating: '5', author: 'Rita Reviewer', url: 'https://example.test/review/smoke', body: 'Spotless loft and a quick team.' });
  const reviewed = await (await get('/book/smoke-loft-one')).text();
  check('a real review shows on the place page with its source and rating markup', reviewed.includes('Spotless loft and a quick team.') && reviewed.includes('from Google') && /"aggregateRating":\{"@type":"AggregateRating","ratingValue":5,"reviewCount":1/.test(reviewed));
  check('a place with no reviews has no rating markup', !(await (await get('/book/smoke-loft-two')).text()).includes('AggregateRating'));
  door('staff_do', 'maint_add', { listing_id: listingId, title: 'Replace the hallway bulb', priority: 'normal' });
  await runTick('guest-ops');
  for (const p of ['/staff/issues', `/staff/issues/${issueId}`, '/staff/maintenance', '/staff/reviews', '/staff/inbox', `/staff/inbox/${thread}`, '/staff/leads?view=aside']) {
    const r = await as(p); const b = await r.text(); check(`portal ${p.replace(/[0-9a-f-]{36}/, ':id')} answers 200`, r.status === 200 && (b.includes('<h1') || p.endsWith(thread) && b.includes(`/staff/inbox?c=chat:${thread}`)), `got ${r.status}`);
  }
  // the inbox (0277): a signed-in person reads and answers by its one route, a visitor never
  const ask = async (b: unknown, cookie: string) => { const r = await fetch(`${BASE}/api/staff/inbox`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, cookie }, body: JSON.stringify(b) }); return { status: r.status, ...(await r.json()) as { ok: boolean; error?: string; data?: { lines?: Array<{ body: string }>; ways?: Array<{ channel: string }> } } }; };
  const conv = `chat:${thread}`, talked = await ask({ action: 'read', what: 'thread', c: conv }, session);
  check('the inbox opens a chat with what was said and a way to answer', talked.ok && !!talked.data?.lines?.some((l) => l.body === 'Do you take pets?') && !!talked.data?.ways?.some((w) => w.channel === 'chat'), JSON.stringify(talked).slice(0, 200));
  const sent = await ask({ action: 'do', do: 'reply', c: conv, channel: 'chat', id: thread, body: 'Shall I hold the loft for you?' }, session);
  check('an answer from the inbox is in the chat', sent.ok && sql(`select count(*) from app.chat_message where thread_id = '${thread}' and author = 'staff' and body = 'Shall I hold the loft for you?'`) === '1', JSON.stringify(sent).slice(0, 200));
  check('a link to a conversation survives the sign-in', decodeURIComponent(decodeURIComponent((await get(`/staff/inbox?c=${conv}`)).headers.get('location') ?? '')).includes(`c=${conv}`));
  check('nobody reads the inbox without signing in', (await ask({ action: 'read', what: 'list' }, '')).status === 401);
  await runTick('notices');
  check('guest notices are emailed in the BOOOK theme', sql(`select count(*) from app.notification_outbox where to_address = 'gina@example.test' and subject in ('We have your report: wifi', 'Fixed: wifi') and html like '%#C9A84C%'`) === '2');

  // ---------------------------------------------------------------- R4 people money: pay, commissions, payroll, company statement, KPIs
  const lastMonth = new Date(); lastMonth.setUTCDate(1); lastMonth.setUTCMonth(lastMonth.getUTCMonth() - 1);
  const lm = lastMonth.toISOString().slice(0, 10);
  await runTick('owner-money');
  check('the tick drafts last month\'s company statement', sql(`select count(*) from app.company_statement where period = '${lm}'`) === '1');
  for (const p of ['/staff/pay', '/staff/commissions', '/staff/payroll', '/staff/company', `/staff/company?month=${lm}`, '/admin/kpis', '/admin/staff']) {
    const r = await as(p); const b = await r.text(); check(`portal ${p} answers 200`, r.status === 200 && b.includes('<h1'), `got ${r.status}`);
  }
  const csv = await as(`/staff/company/export?month=${lm}`);
  check('the company statement downloads as a spreadsheet', csv.status === 200 && (csv.headers.get('content-type') ?? '').startsWith('text/csv') && (await csv.text()).startsWith('Section,Item,Value'));
  check('the export refuses a bad month', (await as('/staff/company/export?month=nope')).status === 404);
  { const u = await get(`/staff/company/export?month=${lm}`); check('the export needs a signed-in staff member', u.status >= 300 && u.status < 400, `got ${u.status}`); }

  // ---------------------------------------------------------------- R4 BOOOK Rewards
  const rw = await get('/rewards'); const rwHtml = await rw.text();
  check('the Rewards page answers with one h1 and its FAQ markup', rw.status === 200 && (rwHtml.match(/<h1/g) ?? []).length === 1 && rwHtml.includes('FAQPage') && rwHtml.includes('Platinum'));
  check('the Rewards page is in the sitemap and the footer', (await (await get('/sitemap.xml')).text()).includes('/rewards') && rwHtml.includes('href="/rewards"'));
  { const r = await asGuest('/account/rewards'); const b = await r.text(); check('the guest sees their rewards', r.status === 200 && b.includes('Your rewards') && b.includes('Member')); }
  { const r = await as('/admin/rewards'); check('Admin Rewards answers 200', r.status === 200 && (await r.text()).includes('Tiers and perks')); }
  { const r = await as('/admin/rewards?view=holidays'); check('Admin Holiday greetings answers 200', r.status === 200 && (await r.text()).includes('Send a greeting on each holiday')); }

  // ---------------------------------------------------------------- R4 "Stuck?" help
  { const r = await as('/api/help'); const j = await r.json() as { settings?: { on?: boolean } }; check('stuck help: a signed-in person gets the settings', r.status === 200 && j.settings?.on === true); }
  { const j = await (await get('/api/help')).json() as { settings?: { on?: boolean } }; check('stuck help: nobody signed in gets it switched off', j.settings?.on === false); }
  { const r = await as('/api/help?portal=staff&slug=requests'); const j = await r.json() as { section?: { title?: string } }; check('stuck help: the guide section opens beside the page', r.status === 200 && !!j.section?.title); }
  { const r = await asGuest('/api/help?portal=staff&slug=requests'); check('stuck help: a guest cannot read the staff guide through it', r.status === 404); }
  { const r = await as('/api/help', { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE }, body: JSON.stringify({ portal: 'staff', route: '/staff/requests/[id]', trigger: 'idle', action: 'shown' }) });
    check('stuck help: what the prompt showed is kept', r.status === 204 && sql(`select count(*) from app.help_stuck_event where route = '/staff/requests/[id]'`) === '1'); }
  { const r = await as('/admin/health'); check('Site health lists where people got stuck', r.status === 200 && (await r.text()).includes('Where people got stuck')); }

  // ---------------------------------------------------------------- R2a: the store app shell
  const APP_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 BoookApp/1 ios';
  const inApp = await (await get('/book', { headers: { 'user-agent': APP_UA } })).text();
  check('inside the app the page is marked before the first paint', /<html[^>]*data-shell="app"[^>]*data-platform="ios"/.test(inApp) && !/<html[^>]*data-shell/.test(bodies.get('/book')!));
  check('/app sends a visitor to the places, a guest to their stays and staff to the portal', ((await get('/app')).headers.get('location') ?? '').endsWith('/book') && ((await asGuest('/app')).headers.get('location') ?? '').endsWith('/account') && ((await as('/app')).headers.get('location') ?? '').endsWith('/staff'));
  check('universal links and app links answer 404 until the store ids are set', (await get('/.well-known/apple-app-site-association')).status === 404 && (await get('/.well-known/assetlinks.json')).status === 404);
  const pushPost = (headers: Record<string, string>) => fetch(`${BASE}/api/app/push`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, ...headers }, body: JSON.stringify({ token: 'smoke-device-token-0123456789', platform: 'ios' }) });
  check('a phone alert token is kept only from the app with someone signed in', (await pushPost({ 'user-agent': 'Mozilla/5.0 Chrome/141', cookie: guestCookie })).status === 204 && (await pushPost({ 'user-agent': APP_UA })).status === 401
    && (await pushPost({ 'user-agent': APP_UA, cookie: guestCookie })).status === 200 && sql(`select count(*) from app.push_device where customer_id is not null`) === '1');
  // What's new and Report a bug fit a phone for every staff role (kit portal-widgets-width, REQ-055): the kit script opens a portal page at 360 and 1440
  // with that role's session, opens both dialogs and fails when the page or a dialog reaches past the window. A crew member starts on Turnovers.
  for (const role of ['admin', 'sales', 'guest_support', 'operations', 'finance', 'crew']) {
    const sid = randomUUID(), uid = randomUUID(), now = Math.floor(Date.now() / 1000);
    sql(`insert into app.staff (id, email, name, role) values ('${uid}', '${role}.widgets@example.test', 'Widget ${role}', '${role}')`);
    const cookie = `__Host-boook_staff=${await seal(newSession({ sid, sub: uid, role, functions: [], aal: 'aal2', sfa: now, mv: 1 }), sessionSecret)}`;
    const width = (page: string) => browserTool('node', ['node_modules/@almash/kit/bin/portal-widgets-width.mjs', '--page', page], { BASE_URL: BASE, PORTAL_COOKIE: cookie, NO_PROXY: '127.0.0.1,localhost', no_proxy: '127.0.0.1,localhost' });
    const o = await width(role === 'crew' ? '/staff/turnovers' : '/staff');
    check(`${role}: What's new and Report a bug fit at 360 and 1440 (almash-portal-widgets-width, REQ-055)`, o.code === 0, o.out.slice(0, 2500));
    // the Agents page (REQ-050): every role opens it and sees its own agent, an Admin sees all six; it fits a phone
    const at = role === 'admin' ? '/admin/agents' : '/staff/agents', ag = await get(at, { headers: { cookie } }), agBody = await ag.text(), cards = (agBody.match(/data-testid="agent-[a-z_]+"/g) ?? []);
    const shown = ({ admin: ['finance', 'growth', 'guest_support', 'operations', 'sales'], sales: ['growth', 'sales'], crew: ['operations'] } as Record<string, string[]>)[role] ?? [role];   // five agents (0300): a desk shows its agent
    check(`${role}: Agents opens and shows ${role === 'admin' ? 'every agent' : 'the agents of the role only'}`, ag.status === 200 && cards.map((c) => c.slice(19, -1)).sort().join() === shown.join(), `${ag.status} ${cards.join(' ')}`);
    if (role === 'admin' || role === 'crew') { const w = await width(at); check(`${role}: Agents fits at 360 and 1440`, w.code === 0, w.out.slice(0, 2500)); }
  }
  // the runner's address (REQ-050): an agent's own key only, off until an Admin switches it on
  { const key = `agk_${'a1'.repeat(32)}`, step = (op: string, k = key) => fetch(`${BASE}/api/agent`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${k}` }, body: JSON.stringify({ op }) });
    check('/api/agent refuses an unknown key', (await step('alive')).status === 401);
    sql(`select app._agent_setup_make(jsonb_build_object('sales', '${createHash('sha256').update(key).digest('hex')}'))`);
    const alive = await step('alive'), j = await alive.json() as { role?: string; enabled?: boolean };
    check('/api/agent knows the Sales agent by its key, and it is off', alive.status === 200 && j.role === 'sales' && j.enabled === false && (await step('next')).status === 403, `${alive.status} ${JSON.stringify(j)}`); }
  // a report sent from the dialog: the kit route stores it through the door and lists it for its reporter
  { const uid = sql(`select id from app.staff where email = 'sales.widgets@example.test'`), now = Math.floor(Date.now() / 1000);
    const ck = `__Host-boook_staff=${await seal(newSession({ sid: randomUUID(), sub: uid, role: 'sales', functions: [], aal: 'aal2', sfa: now, mv: 1 }), sessionSecret)}`;
    const fd = new FormData(); fd.set('report', JSON.stringify({ happened: 'The requests list stays empty after I pick a date range', severity: 'annoying', page: '/staff/requests?x=1', portal: 'staff', logs: [], context: {} }));
    const r = await fetch(`${BASE}/api/bug-report`, { method: 'POST', headers: { cookie: ck, origin: BASE }, body: fd }); const j = await r.json().catch(() => ({})) as { ok?: boolean };
    check('Report a bug: a report is stored and shown on Bug reports', r.status === 200 && j.ok === true && sql(`select count(*) from app.bug_report where page_path = '/staff/requests' and portal = 'staff'`) === '1'
      && (await get('/staff/bug-reports', { headers: { cookie: ck } })).status === 200, `${r.status}`);
    check('Report a bug: a visitor with no session is refused', (await fetch(`${BASE}/api/bug-report`, { method: 'POST', headers: { origin: BASE }, body: fd })).status === 401);
    // its pictures ahead of it (0200), from the website and from the app: one key stores one, and the report names them
    const t = randomBytes(32).toString('hex'), pic = new Uint8Array(readFileSync(new URL('../fixtures/photo.jpg', import.meta.url)));
    sql(`insert into app.staff_app_session (token_hash, staff_id, sid, role, aal, sfa, mv, checked_at, device, expires_at) values ('${createHash('sha256').update(t).digest('hex')}', '${uid}', '${randomUUID()}', 'sales', 'aal2', extract(epoch from now())::bigint, 1, now(), 'smoke', now() + interval '1 hour')`);
    for (const [from, path, who] of [['website', '/api/bug-report', { cookie: ck, origin: BASE }], ['app', '/api/m/v1/staff/bug-report', { authorization: `Bearer ${t}` }]] as const) {
      const group = randomUUID(), key = randomUUID(), about = `/staff/leads/${from}`;
      const shot = async (k: string, headers: Record<string, string> = who) => { const f = new FormData(); f.set('shot', new Blob([pic], { type: 'image/jpeg' }), 'p.jpg'); f.set('group', group); f.set('kind', 'upload'); const x = await fetch(BASE + path, { method: 'POST', headers: { ...headers, 'idempotency-key': k }, body: f }); return { status: x.status, ...(await x.json().catch(() => ({})) as { ok?: boolean; data?: { shot?: { path: string } } }) }; };
      const a = await shot(key), b = await shot(key);
      check(`Report a bug (${from}): a picture sent twice is stored once`, a.status === 200 && !!a.data?.shot?.path.startsWith('bug-reports/') && b.data?.shot?.path === a.data.shot.path && sql(`select count(*) from app.upload_receipt where place = 'bug-shot' and key = '${key}'`) === '1', JSON.stringify([a, b]));
      const f = new FormData(); f.set('report', JSON.stringify({ happened: 'The lead does not open when I press its name', severity: 'annoying', page: about, portal: 'staff', logs: [], context: {}, group, stored: [a.data?.shot] }));
      const s1 = await fetch(BASE + path, { method: 'POST', headers: who, body: f }), s2 = await fetch(BASE + path, { method: 'POST', headers: who, body: f });
      check(`Report a bug (${from}): the report has its picture, and sent again is one report`, s1.status === 200 && s2.status === 200 && sql(`select count(*) || ' ' || max(jsonb_array_length(screenshots)) from app.bug_report where page_path = '${about}'`) === '1 1', `${s1.status} ${s2.status} ${sql(`select count(*) || ' ' || max(jsonb_array_length(screenshots)) from app.bug_report where page_path = '${about}'`)}`);
      check(`Report a bug (${from}): nobody signed in sends no picture`, (await shot(randomUUID(), { origin: BASE })).status === 401);
    } }
  // Every staff and admin page without an id, opened as all six roles (Dec 24: five pages showed the crash screen to a
  // role that may not open them, and crew could not open their own check-ins and pay). A page of the role draws with no
  // error panel; any other sends the person to the one refused answer; nothing raises a crash to-do.
  {
    const staticPages = (dir: string, base: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() && !e.name.startsWith('[') ? staticPages(`${dir}/${e.name}`, `${base}/${e.name}`) : e.name === 'page.tsx' ? [base] : []));
    const all = [...staticPages('src/app/staff', '/staff'), ...staticPages('src/app/admin', '/admin').filter((p) => p !== '/admin')], crashes = () => sql(`select count(*) from app.todo where title like 'Website crash%'`);
    const before = crashes(), broken = /data-testid="(error|refused)-panel"|\\"digest\\":\\"|This page did not load/;
    for (const role of ROLES) {
      const ck = `__Host-boook_staff=${await seal(newSession({ sid: randomUUID(), sub: sql(`select id from app.staff where email = '${role}.widgets@example.test'`), role, functions: [], aal: 'aal2', sfa: Math.floor(Date.now() / 1000), mv: 1 }), sessionSecret)}`;
      const bad: string[] = [], queue = [...all];
      const one = async () => { for (let p = queue.shift(); p; p = queue.shift()) {
        const r = await get(p, { headers: { cookie: ck } }), html = await r.text(), to = r.headers.get('location') ?? '';
        const ok = mayOpen(role, p) ? r.status === 200 && !broken.test(html) : r.status === 307 && to.includes(role === 'crew' && p === '/staff' ? '/staff/turnovers' : '/staff/no-access');
        if (!ok) bad.push(`${p} ${r.status} ${to}`);
      } };
      await Promise.all(Array.from({ length: 6 }, one));
      check(`${role}: all ${all.length} staff and admin pages open or answer "not for your role", none shows the error panel`, bad.length === 0, bad.join('; '));
      const links = [homeOf(role), ...barFor(role).map((x) => x.href), ...groupsFor(role).flatMap((g) => g.links.map((x) => x.href)), ...youFor(role).map((x) => x.href)];
      const home = await (await get(homeOf(role), { headers: { cookie: ck } })).text();
      check(`${role}: every link of the menu is on the page and opens for the role`, links.every((h) => mayOpen(role, h) && all.includes(h) && home.includes(`href="${h}"`)), links.filter((h) => !mayOpen(role, h) || !home.includes(`href="${h}"`)).join(', '));
    }
    check('no role refusal raised a "Website crash" to-do', crashes() === before);
  }
  // the app's Visitors screen (REQ-112, REQ-120): the Live map above the list for the roles that see it on the site
  for (const [role, sees] of [['sales', true], ['operations', false]] as const) {
    const t = randomBytes(32).toString('hex');
    sql(`insert into app.staff_app_session (token_hash, staff_id, sid, role, aal, sfa, mv, checked_at, device, expires_at) select '${createHash('sha256').update(t).digest('hex')}', id, '${randomUUID()}', '${role}', 'aal2', extract(epoch from now())::bigint, 1, now(), 'smoke', now() + interval '1 hour' from app.staff where email = '${role}.widgets@example.test'`);
    const r = await fetch(`${BASE}/api/m/v1/staff/screen?path=/staff/visitors`, { headers: { authorization: `Bearer ${t}` } }), j = await r.json() as { data?: { blocks: Array<{ t: string; data?: { pins?: unknown[] }; live?: { ask: string } }> } };
    const map = j.data?.blocks.find((b) => b.t === 'livemap');
    check(`${role}: the app's Visitors ${sees ? 'has the live map' : 'is the list only'}`, r.status === 200 && (sees ? Array.isArray(map?.data?.pins) && map?.live?.ask === '/staff/live-map' : !map), `${r.status} ${JSON.stringify(j).slice(0, 200)}`);
    const n = await fetch(`${BASE}/api/m/v1/staff/live-map?now=1`, { headers: { authorization: `Bearer ${t}` } }), k = await n.json() as { ok?: boolean; code?: string; data?: { now?: unknown[] } };
    check(`${role}: the app ${sees ? 'asks who is here now' : 'is told there is no map'}`, sees ? n.status === 200 && Array.isArray(k.data?.now) : n.status === 404 && k.code === 'not_found', `${n.status} ${JSON.stringify(k).slice(0, 200)}`);
    // the same inbox in the app (0277): Operations answers a chat as on the site
    const c0 = `chat:${sql(`select id from app.chat_thread where visitor_key is not null order by created_at limit 1`)}`, auth = { authorization: `Bearer ${t}` };
    const talk = await fetch(`${BASE}/api/m/v1/staff/screen?path=${encodeURIComponent(`/staff/inbox?c=${c0}`)}`, { headers: auth }), said = await talk.text();
    check(`${role}: the app opens a conversation`, talk.status === 200 && said.includes('Answer in the chat') && said.includes('Do you take pets?'), `${talk.status} ${said.slice(0, 200)}`);
    const wrote = await fetch(`${BASE}/api/m/v1/staff/act`, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ do: 'inbox', p: { do: 'reply', c: c0, channel: 'chat', id: c0.slice(5), body: `From the app, ${role}.` } }) });
    check(`${role}: an answer from the app is in the chat`, wrote.status === 200 && sql(`select count(*) from app.chat_message where body = 'From the app, ${role}.' and author = 'staff'`) === '1', `${wrote.status} ${(await wrote.text()).slice(0, 200)}`);
    if (sees) check('nobody signed in asks for no map', (await fetch(`${BASE}/api/m/v1/staff/live-map?now=1`)).status === 401);
  }
  // ---- photos sent behind the person (REQ-112, 0192): one key stores one file, and nobody uses the file of someone else
  { const send = (path: string, fields: Record<string, string>, key: string, o: { cookie?: string; bearer?: string; file?: string } = {}) => {
      const f = new FormData(); for (const [k, v] of Object.entries(fields)) f.append(k, v);
      if (o.file) f.append(o.file, new Blob([jpg], { type: 'image/jpeg' }), 'p.jpg');
      return fetch(BASE + path, { method: 'POST', redirect: 'manual', headers: { origin: BASE, accept: 'application/json', 'idempotency-key': key, ...(o.cookie ? { cookie: o.cookie } : {}), ...(o.bearer ? { authorization: `Bearer ${o.bearer}` } : {}) }, body: f });
    };
    const said = async (r: Response) => ({ status: r.status, ...(await r.json().catch(() => ({})) as { id?: string; message?: string; error?: string; data?: { id?: string } }) });
    const photos = () => Number(sql(`select count(*) from app.listing_photo where listing_id = '${prop.id}'`)), had = photos(), k1 = randomUUID();
    const one = await said(await send('/api/owner/photo', { listing_id: prop.id, picked: '1' }, k1, { cookie: ownerCookie, file: 'photos' })), two = await said(await send('/api/owner/photo', { listing_id: prop.id, picked: '1' }, k1, { cookie: ownerCookie, file: 'photos' }));
    check('uploads: the same photo sent twice is stored once and answered the same', one.status === 200 && two.status === 200 && !!one.id && one.id === two.id && photos() === had + 1, JSON.stringify([one, two]));
    const app1 = await said(await send(`/api/m/v1/owner/properties/${prop.id}/photos`, { picked: '2' }, k1, { bearer: ownerSession, file: 'photos' }));
    check('uploads: the app and the site share the key, so a photo is never there twice', app1.status === 200 && app1.data?.id === one.id && photos() === had + 1, JSON.stringify(app1));
    const other = await said(await send('/api/owner/photo', { listing_id: prop.id }, k1, { cookie: guestCookie, file: 'photos' })), none = await send('/api/owner/photo', { listing_id: prop.id }, k1, { file: 'photos' });
    check('uploads: another account is refused with the same key, and nobody signed in is asked to', other.status === 422 && !other.id && none.status === 401 && photos() === had + 1, `${JSON.stringify(other)} ${none.status}`);
    sql(`delete from app.listing_photo where id = '${one.id}'`);
    // a report: its photo first, then the words, then the photo joins them
    const held = randomUUID(), words = randomUUID(), wait = await said(await send('/api/account/issue', { number: rj.number! }, held, { cookie: guestCookie, file: 'photos' }));
    const strange = await said(await send('/api/account/issue', { number: rj.number! }, randomUUID(), { cookie: ownerCookie, file: 'photos' }));
    check('uploads: only the guest of a stay may send files for it', wait.status === 200 && wait.id === held && strange.status === 422, JSON.stringify([wait, strange]));
    const say = () => send('/api/account/issue', { number: rj.number!, category: 'heating_cooling', body: 'The heating makes a loud noise at night.' }, words, { cookie: guestCookie });
    const rep1 = await said(await say()), rep2 = await said(await say()), of = () => sql(`select count(*) from app.stay_file where issue_id = '${rep1.id}'`);
    check('uploads: the words of a report go at once and once', rep1.status === 200 && rep1.id === rep2.id && of() === '0', JSON.stringify([rep1, rep2]));
    const theft = await said(await send('/api/account/issue', { number: rj.number!, issue: rep1.id!, files: held }, randomUUID(), { cookie: ownerCookie })), join = randomUUID();
    const j1 = await send('/api/account/issue', { number: rj.number!, issue: rep1.id!, files: held }, join, { cookie: guestCookie }), j2 = await send(`/api/m/v1/stays/${rj.number}/issue`, { issue: rep1.id!, files: held }, join, { bearer: guestCookie.split('=')[1]! });
    check('uploads: its photo joins it once, never through another account', theft.status === 422 && j1.status === 200 && j2.status === 200 && of() === '1', `${JSON.stringify(theft)} ${j1.status} ${j2.status} ${of()}`);
    // a visit: no photos, no finish, and in a browser many at once while the person goes on
    const crewId = sql(`select id from app.staff where email = 'operations.widgets@example.test'`), crew = `__Host-boook_staff=${await seal(newSession({ sid: randomUUID(), sub: crewId, role: 'operations', functions: [], aal: 'aal2', sfa: Math.floor(Date.now() / 1000), mv: 1 }), sessionSecret)}`;
    const visit = sql(`insert into app.checkin_visit (booking_id, seq, due_on, status, slot_at) select id, 90, current_date, 'booked', now() from app.booking where number = '${rj.number}' returning id`).split('\n')[0]!;
    const items = JSON.parse(sql('select to_json(checklist) from app.checkin_setting')) as string[];
    const f = new FormData(); f.set('what', 'checkin'); f.set('id', visit); for (const i of items) { f.append('item', i); f.append(`ok:${i}`, 'yes'); }
    const early = await fetch(`${BASE}/api/staff/finish`, { method: 'POST', headers: { origin: BASE, cookie: crew, accept: 'application/json', 'idempotency-key': randomUUID() }, body: f });
    check('uploads: a visit cannot be finished before its photos are in', early.status === 422 && sql(`select status from app.checkin_visit where id = '${visit}'`) === 'booked', String(early.status));
    const o = await browserTool('node', ['scripts/check-uploads.mjs', visit], { BASE_URL: BASE, CHECK_COOKIE: crew });
    check('uploads: a phone picks several photos, finishes, moves on, and finds the visit done with its photos (check-uploads)', o.code === 0, o.out.slice(0, 2500));
    if (!process.env.SMOKE_HOLD) check('uploads: the visit is done on the server with every photo, once', sql(`select status || ' ' || (select count(*) from app.stay_file where checkin_visit_id = v.id) from app.checkin_visit v where id = '${visit}'`) === 'done 5', sql(`select status from app.checkin_visit where id = '${visit}'`)); }

  // the tools above a staff list (platform REQ-112): only a signed-in person keeps a sort, and it is theirs
  { const uid = sql(`select id from app.staff where email = 'admin.widgets@example.test'`);
    sql(`insert into app.todo (title, priority, role, source, created_at) select 'List row no' || lpad(n::text, 2, '0'), 1 + n % 3, 'sales', 'lists:' || n, now() - n * interval '1 hour' from generate_series(1, 70) n`);
    const admin = `__Host-boook_staff=${await seal(newSession({ sid: randomUUID(), sub: uid, role: 'admin', functions: [], aal: 'aal2', sfa: Math.floor(Date.now() / 1000), mv: 1 }), sessionSecret)}`;
    const keep = (sort: string, headers: Record<string, string> = {}) => get('/api/list-sort', { method: 'POST', headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', ...headers }, body: JSON.stringify({ list: 'tasks-sales', sort }) }).then((r) => r.status);
    check('lists: a sort is kept only for a signed-in person, and only a known one', await keep('az') === 401 && await keep('random', { cookie: admin }) === 400 && await keep('usual', { cookie: admin }) === 204 && sql(`select sort from app.list_sort where person = '${uid}' and list = 'tasks-sales'`) === 'usual');
    const o = await browserTool('node', ['scripts/check-lists.mjs', '/staff/tasks?role=all', 'tasks-sales'], { BASE_URL: BASE, CHECK_COOKIE: admin });
    check('lists: find, filter, Show more and a remembered sort at 375 and 1440 (check-lists)', o.code === 0, o.out.slice(0, 2500)); }

  // no text over text, cut off, under 12 px or off the side, on one page of every kind, at 375 and 1440 (scripts/check-text-fit.mjs)
  { const uid = sql(`select id from app.staff where email = 'admin.widgets@example.test'`), now = Math.floor(Date.now() / 1000);
    const admin = `__Host-boook_staff=${await seal(newSession({ sid: randomUUID(), sub: uid, role: 'admin', functions: [], aal: 'aal2', sfa: now, mv: 1 }), sessionSecret)}`;
    for (const [who, cookie, pages] of [['a visitor', '', '/,/book,/book/smoke-loft-one,/owners,/contact,/faq,/stays,/rentals/loft/toronto,/stays/condo/in/canada-ontario-toronto,/guides/boat-and-jet-ski-licence-ontario,/guides/toronto-short-term-rental-rules,/find,/notes'], ['a guest', guestCookie, '/account,/account/profile,/account/rewards'], ['an owner', ownerCookie, '/owner,/owner/stays,/owner/statements,/owner/documents'],
      ['staff', admin, '/staff,/staff/requests,/staff/calendar,/staff/records,/staff/money,/staff/alerts,/admin/settings,/admin/logs']] as const) {
      const o = await browserTool('node', ['scripts/check-text-fit.mjs', pages, '320,375,1440'], { BASE_URL: BASE, CHECK_COOKIE: cookie });
      check(`${who}: no text overlaps, is cut off or runs off the side at 320, 375 and 1440 (check-text-fit)`, o.code === 0, o.out.slice(0, 2500));
    } }
  // ---------------------------------------------------------------- still to pay: one list on the site and in the app, each row paid at today's amount
  const owedStay = sql(`with b as (select (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'smoke-loft-three', 'check_in', current_date + 60, 'check_out', current_date + 64, 'guests', 1, 'name', 'Owen Owes', 'email', 'owen.owes@example.test'), 'visitor-owen-owes', 'rk-owen-owes') ->> 'booking_id')::uuid as id) select id from b`);
  const firstOffer = door('staff_do', 'offer_send', { id: owedStay }).offer_token!, nextOffer = door('staff_do', 'price_change', { id: owedStay, op: 'add', label: 'Airport pickup', amount: '50' }).offer_token!;
  const oldLink = await get(`/offer/${firstOffer}`), newLink = visibleText(await (await get(`/offer/${nextOffer}?changed=1`)).text());
  check('offer: a changed price sends the next version, and the old link opens it', (oldLink.headers.get('location') ?? '').includes(`/offer/${nextOffer}`) && /Airport pickup/.test(newLink) && /newest one/.test(newLink), `${oldLink.status} ${oldLink.headers.get('location')}`);
  sql(`select app.offer_sign('${nextOffer}', 'Owen Owes', true, 'smoke', 'data:image/png;base64,' || repeat('A', 300))`);
  const owedToken = (JSON.parse(sql(`select app.account_link_start('owen.owes@example.test')`)) as { token: string }).token;
  const owedCookie = ((await get(`/account-link/${owedToken}`)).headers.getSetCookie().find((c) => c.startsWith('__Host-boook_guest=')) ?? '').split(';')[0]!, bearer = decodeURIComponent(owedCookie.split('=').slice(1).join('='));
  const asOwen = async (path: string) => visibleText(await (await get(path, { headers: { cookie: owedCookie } })).text());
  const appOwed = async () => ((await (await fetch(`${BASE}/api/m/v1/owed`, { headers: { authorization: `Bearer ${bearer}`, 'x-boook-build': '99' } })).json()) as { data: Array<{ key: string; cents: number }> }).data;
  const appPay = async (key: string) => ((await (await fetch(`${BASE}/api/m/v1/owed/pay`, { method: 'POST', headers: { authorization: `Bearer ${bearer}`, 'content-type': 'application/json', 'x-boook-build': '99' }, body: JSON.stringify({ key }) })).json()) as { data: { url: string } }).data.url;
  const payFake = async (url: string) => { const id = /\/pay\/test\/([0-9a-f-]{36})/.exec(url)?.[1]; await fetch(`${BASE}/api/m/v1/pay/test/${id}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-boook-build': '99' }, body: JSON.stringify(url.includes('offer=') ? { offer: /offer=([a-f0-9]+)/.exec(url)![1] } : { back: decodeURIComponent(/back=([^&#]+)/.exec(url)![1]!) }) }); };
  const owedNumber = sql(`select number from app.booking where id = '${owedStay}'`), owedNow = () => Number(sql(`select app.booking_balance_cents('${owedStay}')`));
  check('still to pay: a signed stay is on the first page and on the stay', /Still to pay/.test(await asOwen('/account')) && /Still to pay/.test(await asOwen(`/account/stays/${owedNumber}`)) && (await appOwed())[0]?.cents === owedNow());
  await payFake(await appPay((await appOwed())[0]!.key));
  check('still to pay: paid, the list is empty and the stay is confirmed', (await appOwed()).length === 0 && !/Still to pay/.test(await asOwen('/account')) && sql(`select status from app.booking where id = '${owedStay}'`) === 'confirmed');
  const dearer = door('staff_do', 'price_change', { id: owedStay, op: 'add', label: 'Extra bed', amount: '40' });
  sql(`update app.booking set status = 'checked_in' where id = '${owedStay}'; insert into app.stay_claim (booking_id, amount_cents, reason, status, sent_at, created_by) values ('${owedStay}', 12000, 'Broken lamp in the bedroom', 'sent', now(), '${adminId}')`);
  const two = await asOwen('/account'), rows = await appOwed();
  check('still to pay: a dearer price and a damage claim are two rows with a total', dearer.mail === 'stay_price_changed' && rows.length === 2 && two.replace(/<!--.*?-->|,/g, '').includes(`Total $${((owedNow() + 12000) / 100).toFixed(2)}`) && /Damage claim/.test(two), two.slice(two.indexOf('Still to pay'), two.indexOf('Still to pay') + 400));
  // signed, never paid, and the days are gone: nobody is asked for money
  const goneStay = sql(`with b as (select (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'smoke-loft-three', 'check_in', current_date + 80, 'check_out', current_date + 83, 'guests', 1, 'name', 'Owen Owes', 'email', 'owen.owes@example.test'), 'visitor-owen-gone', 'rk-owen-gone') ->> 'booking_id')::uuid as id) select id from b`);
  const goneOffer = door('staff_do', 'offer_send', { id: goneStay }).offer_token!;
  sql(`select app.offer_sign('${goneOffer}', 'Owen Owes', true, 'smoke', 'data:image/png;base64,' || repeat('A', 300)); update app.booking set check_in = current_date - 9, check_out = current_date - 6 where id = '${goneStay}'; set session_replication_role = replica;
    update app.signature s set document = app.agreement_text(b, o.total_cents, o.deposit_cents, s.template_version), document_sha256 = encode(sha256(convert_to(app.agreement_text(b, o.total_cents, o.deposit_cents, s.template_version), 'UTF8')), 'hex') from app.booking b, app.offer o where b.id = '${goneStay}' and s.booking_id = b.id and o.id = s.offer_id; set session_replication_role = default`); // the clock went on, so the signed text has the days that are gone too
  const goneNumber = sql(`select number from app.booking where id = '${goneStay}'`), goneOn = [await asOwen(`/account/stays/${goneNumber}`), visibleText(await (await get(`/offer/${goneOffer}`)).text())];
  check('still to pay: a signed stay whose days are gone asks nobody for money', (await appOwed()).length === 2 && goneOn.every((t) => /These dates have passed/.test(t) && /You owe nothing/.test(t) && !/Pay to confirm|left to pay|Still to pay/.test(t)), goneOn[0]!.slice(0, 600));
  if (!process.env.SMOKE_HOLD) {
    const claimUrl = await appPay(rows.find((r) => r.key.startsWith('claim:'))!.key); await payFake(claimUrl);
    check('still to pay: the claim is paid by card and closes by itself', claimUrl.includes('claim=') && sql(`select status || paid_cents from app.stay_claim where booking_id = '${owedStay}'`) === 'paid12000' && (await appOwed()).length === 1);
  }

  // documents to sign (REQ-112): a PDF goes up and out, is signed by its private link, and comes back with its certificate
  { const own = { origin: BASE, cookie: session }, form = new FormData();
    form.set('file', new Blob([Buffer.from(await samplePdf())], { type: 'application/pdf' }), 'waiver.pdf'); form.set('title', 'Pool waiver'); form.set('signers', JSON.stringify([{ name: 'Wes Waiver', email: 'wes@example.test', party_kind: 'other' }]));
    const send = async (path: string, body: unknown, headers: Record<string, string> = own) => { const r = await fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json().catch(() => ({})) as Record<string, unknown> }; };
    const up = await fetch(`${BASE}/api/staff/sign-doc`, { method: 'POST', headers: own, body: form }), id = String(((await up.json()) as { id?: string }).id), mine = `/api/staff/sign-doc/${id}`;
    const saved = await send(mine, { what: 'save', fields: [{ id: 'a', kind: 'signature', who: 'signer', n: 0, page: 1, x: 0.1, y: 0.8, w: 0.3, h: 0.05 }] });
    const sent = await send(mine, { what: 'send', updated_at: saved.body.updated_at });
    check('documents: a PDF is uploaded, saved and sent', up.status === 200 && saved.status === 200 && sent.status === 200 && (sent.body.lost as unknown[]).length === 0, `${up.status} ${JSON.stringify(saved.body)} ${JSON.stringify(sent.body)}`.slice(0, 400));
    check('documents: nobody else uploads or reads it', (await fetch(`${BASE}/api/staff/sign-doc`, { method: 'POST', headers: { origin: BASE }, body: form })).status === 401 && (await get(mine)).status === 401);
    const link = /\/sign\/[0-9a-f]{64}/.exec(sql(`select body_text from app.notification_outbox where to_address = 'wes@example.test' and template = 'document_to_sign'`))?.[0] ?? '', file = sql(`select sent_sha256 from app.sign_doc where id = '${id}'`), opened = await get(link), page = await opened.text();
    check('documents: the link opens the page, closed to search engines and with no prize game', opened.status === 200 && /<h1[^>]*>Pool waiver/.test(page) && (opened.headers.get('x-robots-tag') ?? '').includes('noindex') && (await get(`/api${link}`)).headers.get('content-type') === 'application/pdf');
    check('documents: a scan packed as JPEG 2000 may be drawn there, and nowhere else', (opened.headers.get('content-security-policy') ?? '').includes("'wasm-unsafe-eval'") && !csp.includes('wasm-unsafe-eval'));
    check('documents: a wrong link shows nothing', /This link does not work/.test(await (await get(`/sign/${'0'.repeat(64)}`)).text()) && (await get(`/api/sign/${'0'.repeat(64)}`)).status === 404);
    const answer = { method: 'typed', signed_name: 'Wes Waiver', consent: true, file_sha256: file, values: {} };
    check('documents: a signature from another website, or without a yes, is refused', (await send(`/api${link}`, answer, { origin: 'https://evil.example.test' })).status === 403 && (await send(`/api${link}`, { ...answer, consent: false }, { origin: BASE })).status >= 400 && sql(`select status from app.sign_doc where id = '${id}'`) === 'sent');
    const done = await send(`/api${link}`, answer, { origin: BASE }); await runTick('sign-copies');
    // the site makes the copy itself after its answer; when it holds the job, the tick above has nothing to do
    for (let i = 0; i < 50 && sql(`select count(*) from app.notification_outbox where template in ('document_signed', 'staff_document_signed')`) !== '2'; i++) await new Promise((r) => setTimeout(r, 200));
    const copy = await as(`${mine}?what=signed`);
    check('documents: signed, and the signed copy reaches both', done.status === 200 && sql(`select status from app.sign_doc where id = '${id}'`) === 'signed' && copy.headers.get('content-type') === 'application/pdf' && (await copy.arrayBuffer()).byteLength > 3000 && sql(`select string_agg(template, ',' order by template) from app.notification_outbox where template in ('document_signed', 'staff_document_signed')`) === 'document_signed,staff_document_signed', `${done.status} ${JSON.stringify(done.body)}`);
    for (const p of ['/staff/documents', `/staff/documents/${id}`]) { const r = await as(p); check(`portal ${p.replace(id, ':id')} answers 200`, r.status === 200 && (await r.text()).includes('Pool waiver')); }
  }

  // suppliers (REQ-112): a repair opens the price comparison filled in, the prices are saved by the page's own address, and nobody else works with them
  { const role = async (r: string) => { const cookie = `__Host-boook_staff=${await seal(newSession({ sid: randomUUID(), sub: sql(`select id from app.staff where email = '${r}.widgets@example.test'`), role: r, functions: [], aal: 'aal2', sfa: Math.floor(Date.now() / 1000), mv: 1 }), sessionSecret)}`;
      return { page: async (p: string) => { const x = await get(p, { headers: { cookie } }); return { status: x.status, text: visibleText(await x.text()) }; }, send: async (what: string, body: unknown) => { const x = await fetch(`${BASE}/api/staff/supplier-quotes`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, cookie }, body: JSON.stringify({ what, ...(body as object) }) }); return { status: x.status, body: await x.json().catch(() => ({})) as { id?: string } }; } }; };
    const ops = await role('operations'), sales = await role('sales'), bulb = sql(`select id from app.maintenance_item where title = 'Replace the hallway bulb'`);
    const start = await ops.page(`/staff/supplier-prices?repair=${bulb}`), item = await ops.send('item', { title: 'Replace the hallway bulb', work: true, about_kind: 'repair', about_ref: bulb });
    const quote = await ops.send('quote', { item_id: item.body.id, supplier: 'Example Electric', kind: 'trade', unit_price: '85', currency: 'CAD' }), after = await ops.page('/staff/supplier-prices'), again = await ops.page(`/staff/supplier-prices?repair=${bulb}`);
    check('supplier prices: Operations compare the prices of a repair', start.status === 200 && item.status === 200 && quote.status === 200 && /Example Electric/.test(after.text) && /85/.test(after.text) && /What we want prices for/.test(start.text) && !/What we want prices for/.test(again.text), `${start.status} ${JSON.stringify(item)} ${JSON.stringify(quote)}`);
    check('supplier prices: Sales and a visitor cannot', (await sales.send('item', { title: 'Mops' })).status >= 400 && !/Example Electric/.test((await sales.page('/staff/supplier-prices')).text) && (await fetch(`${BASE}/api/staff/supplier-quotes`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE }, body: '{"what":"item","title":"Mops"}' })).status === 401);
    door('admin_do', 'crew_first', { staff_id: sql(`select id from app.staff where email = 'crew.widgets@example.test'`) });
    const plan = await as('/staff/crew-plan'), mine = visibleText(await (await asOwner('/owner')).text());
    check('crew plan: the first choice for turnovers is shown', plan.status === 200 && /First choice/.test(await plan.text()));
    check('owner home: the money comes first', /On its way to you/.test(mine) && mine.indexOf('On its way to you') < mine.indexOf('Stays ahead'), mine.slice(0, 500)); }

  // the shared staff tools, used for real by every role that has them (platform REQ-046, scripts/check-staff-tools.mjs)
  { const now = Math.floor(Date.now() / 1000), staffCookies: Record<string, string> = {};
    for (const role of ROLES) staffCookies[role] = `__Host-boook_staff=${await seal(newSession({ sid: randomUUID(), sub: sql(`select id from app.staff where email = '${role}.widgets@example.test'`), role, functions: [], aal: 'aal2', sfa: now, mv: 1 }), sessionSecret)}`;
    const o = await browserTool('node', ['scripts/check-staff-tools.mjs'], { BASE_URL: BASE, PGDATABASE: DB, STAFF_COOKIES: JSON.stringify(staffCookies) });
    check('staff tools: inbox, leads, scripts, prize code, documents and tips work for each role (check-staff-tools)', o.code === 0, o.out.slice(0, 2500)); }

  // SMOKE_HOLD=<file>: stop here with the seeded server up, for checks by hand or with a browser script. The file gets a signed-in cookie for every
  // role, the guest and the owner, and the ids of the seeded stay. Ctrl+C ends it.
  if (process.env.SMOKE_HOLD) {
    const now = Math.floor(Date.now() / 1000), cookies: Record<string, string> = { guest: guestCookie, owner: ownerCookie };
    for (const role of ['admin', 'sales', 'guest_support', 'operations', 'finance', 'crew']) cookies[role] = `__Host-boook_staff=${await seal(newSession({ sid: randomUUID(), sub: sql(`select id from app.staff where email = '${role}.widgets@example.test'`), role, functions: [], aal: 'aal2', sfa: now, mv: 1 }), sessionSecret)}`;
    writeFileSync(process.env.SMOKE_HOLD, JSON.stringify({ base: BASE, db: DB, tick, cookies, booking: bookingId, stay: rj.number, listing: listingId, property: prop.id, lead: leadId }, null, 1));
    console.log(`smoke: held at ${BASE}, session file ${process.env.SMOKE_HOLD}`);
    await new Promise(() => { setInterval(() => undefined, 60_000); });
  }
  // revoke
  await signed('POST', '/internal/v1/staff/revoke', { sid });
  check('a session the hub revoked is refused at once', (await as('/staff')).status === 307);

  // ---- local businesses (REQ-119): import, page, request, answer, claim, feed
  const mapRow = (id: string, name: string, kinds: string[], lat: number) => ({ id, name, kinds, style: 'motel', listed: true, town: 'Huntsville', region: 'ON', lat, lng: -79.22, website: `https://${id}.example.test/`, phone: '+15555550101', email: null });
  sql(`select app.supply_import('${JSON.stringify({ release: 'smoke', rows: [mapRow('pine', 'Pine Lake Motel', ['stay'], 45.33), mapRow('oak', 'Oak Hill Inn', ['stay'], 45.35), mapRow('elm', 'Elm Road Cabins', ['stay'], 45.37)] })}'::jsonb)`);
  sql(`select app.supply_import('${JSON.stringify({ release: 'smoke', rows: [['dock', 'Harbour Dock Boats', 43.64], ['pier', 'Pier Six Boats', 43.66], ['quay', 'Old Quay Boats', 43.68]].map(([id, name, lat]) => ({ ...mapRow(String(id), String(name), ['boat'], Number(lat)), lng: -79.38, town: 'Toronto' })) })}'::jsonb)`);
  sql(`select app.supply_site_result((select jsonb_agg(jsonb_build_object('id', id, 'state', 'ok', 'email', 'info@' || source_id || '.example.test', 'email_sure', true, 'emailUrl', 'https://' || source_id || '.example.test/contact', 'noSolicit', false, 'offers', '["wifi","pool","pets"]'::jsonb, 'price', '{"cents":9900,"unit":"night","url":"https://x.example.test/"}'::jsonb, 'photos', jsonb_build_array('https://' || source_id || '.example.test/1.jpg'), 'photos_url', 'https://' || source_id || '.example.test/photos')) from app.supply_business))`);
  const appList = async (q: string) => ((await (await get(`/api/m/v1/book${q}`)).json()) as { data: { cards: Array<{ slug: string; url?: string }> } }).data.cards;
  const picked = await get('/pick?kind=jet_ski&from=2028-01-10&to=2028-01-11');
  check('by kind: nothing of a kind is said plainly, with the form still there (REQ-148)', picked.status === 200 && /data-testid="none"[\s\S]*data-testid="pick-form"/.test(await picked.text()));
  check('local: a boat company near Toronto is in the app list with its own link', (await appList('?type=boat&where=near')).some((l) => l.url?.endsWith('/find/b/harbour-dock-boats-toronto')));
  check('local: the menu pages show the businesses themselves', (await (await get('/boats')).text()).includes('/find/b/harbour-dock-boats-toronto') && (await get('/stays')).status === 200 && (await get('/chauffeur')).status === 200);
  const bizPage = await get('/find/b/pine-lake-motel-huntsville'), bizHtml = await bizPage.text();
  check('local: a business page is 200, indexable, with its price and no contact details', bizPage.status === 200 && !/noindex/.test(bizHtml) && bizHtml.includes('From $99 a night') && !/5550101|info@pine/.test(bizHtml), String(bizPage.status));
  check('local: a business page is a plain request: no word of the business being asked, no way to reach it (REQ-140)', bizHtml.includes('Request these dates') && !/does not take requests|Our team contacts|Ask our team|Who you rent from|How booking works/.test(bizHtml) && !/<a [^>]*href="https:\/\/pine\.example\.test/.test(bizHtml));
  check('local: the page is complete: its website\'s photo with its credit, a calendar, the request form (REQ-122)', ['/media/site/', 'data-testid="calendar"', 'id="request"'].every((t) => bizHtml.includes(t)) && !/aggregateRating|priceRange/.test(bizHtml), ['/media/site/', 'data-testid="calendar"'].filter((t) => !bizHtml.includes(t)).join(', '));
  check('local: it says who made the page and how to claim it', bizHtml.includes('Is this your business?') && bizHtml.includes('overturemaps.org'));
  const onStays = await (await get('/find/stays/on')).text();
  check('local: a province page names the province, not one of its towns', /<h1[^>]*>[^<]*(<!-- -->)?[^<]*(<!-- -->)?Ontario<\/h1>/.test(onStays) && !/What it costs in <!-- -->(?!Ontario)/.test(onStays));
  check('local: place pages are 200 and an empty or unknown place is 404', (await get('/find')).status === 200 && (await get('/find/stays/on')).status === 200 && (await get('/find/stays/on/huntsville')).status === 200 && (await get('/find/jet-skis/on')).status === 404 && (await get('/find/tools')).status === 404 && (await get('/find/b/nobody')).status === 404);
  const supplyFeed = await (await get('/api/public/supply?v=1')).json() as { v: number; items: Array<{ url: string; home: string; kind: string }>; next: string | null };
  check('local: the feed answers with absolute addresses and no car', supplyFeed.v === 1 && supplyFeed.next === null && supplyFeed.items.length >= 3 && supplyFeed.items.every((i) => i.home === 'boook' && i.url.startsWith(BASE) && i.kind !== 'car'), JSON.stringify(supplyFeed).slice(0, 300));
  const pineItem = sql(`select i.id from app.supply_item i join app.supply_business b on b.id = i.business_id where b.source_id = 'pine'`);
  const postForm = (body: Record<string, unknown>) => fetch(`${BASE}/api/capture`, { method: 'POST', headers: { origin: BASE, 'content-type': 'application/json', 'x-real-ip': '203.0.113.77' }, body: JSON.stringify(body) });
  const asked = await postForm({ form: 'supply_request', listing: pineItem, check_in: future(20), check_out: future(22), guests: 2, name: 'Vera Visitor', email: 'vera@example.test', phone: '+1 555 555 0177' }), askedJson = await asked.json() as { number?: string };
  check('local: a request is stored, the visitor is emailed, and staff call a business we may not email', asked.status === 200 && !!askedJson.number && sql(`select count(*) from app.notification_outbox where to_address = 'vera@example.test' and template = 'supply_request_by_team' and body_text not like '%We sent your dates%'`) === '1' && (askedJson as { sent?: boolean }).sent === false && sql(`select count(*) from app.todo where ref like 'supply-ask:%'`) === '1', JSON.stringify(askedJson));
  const claimAsk = await postForm({ form: 'supply_claim', listing: 'pine-lake-motel-huntsville', email: 'boss@pine.example.test', role: 'claim' });
  const lateSql = async (q: string) => { for (let i = 0; i < 40; i++) { const v = sql(q); if (v) return v; await new Promise((r) => setTimeout(r, 250)); } return ''; };   // a claim email is queued after the answer is out
  const claimPath = /\/claim\/[a-f0-9]{64}/.exec(await lateSql(`select body_text from app.notification_outbox where to_address = 'boss@pine.example.test' and template = 'supply_claim_link'`))?.[0] ?? '';
  const claimPageRes = await get(claimPath || '/claim/x'), claimHtml = await claimPageRes.text();
  check('local: an address on its own domain gets the claim link; opening it changes nothing', claimAsk.status === 200 && !!claimPath && claimPageRes.status === 200 && /noindex/.test(claimHtml) && claimHtml.includes('Remove my business') && !claimHtml.includes('This link has ended') && sql(`select count(*) from app.supply_business where customer_id is not null`) === '0');
  const listing = await (await get('/book')).text();
  check('local: a website photo in the list has its credit and says who asks', /\/media\/site\/[0-9a-f-]{36}\/0/.test(listing) && !/<img[^>]+dock\.example\.test/.test(listing) && listing.includes('Photo: Harbour Dock Boats'));
  const oakAsk = await postForm({ form: 'supply_claim', listing: 'oak-hill-inn-huntsville', email: 'boss@oak.example.test', role: 'photos' });
  const oakPath = /\/claim\/[a-f0-9]{64}\?do=photos/.exec(await lateSql(`select body_text from app.notification_outbox where to_address = 'boss@oak.example.test' and template = 'supply_claim_link'`))?.[0] ?? '', oakToken = oakPath.slice(7, 71), oakPage = await (await get(oakPath || '/claim/x')).text();
  const oakOff = await fetch(`${BASE}/api/m/v1/listings/claim`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: oakToken, photos_off: true }) });
  check('local: Remove my photos: the link shows three choices, the app sends the same, and the page stays without them (REQ-129)', oakAsk.status === 200 && oakPage.includes('Remove my photos') && oakPage.includes('Remove my business') && oakPage.includes('Claim')  && oakOff.status === 200
    && (await (await get(oakPath)).text()).includes('are off your page') && (await get('/find/b/oak-hill-inn-huntsville')).status === 200 && !(await (await get('/api/m/v1/listings/screen?path=/find/b/oak-hill-inn-huntsville')).text()).includes('oak.example.test/1.jpg') && (await (await get('/api/m/v1/listings/screen?path=/find/b/elm-road-cabins-huntsville')).text()).includes('Photos: Elm Road Cabins'));
  const claimPost = async (p: Record<string, unknown>) => (await (await fetch(`${BASE}/api/m/v1/listings/claim`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(p) })).json()) as { ok: boolean; data?: { go?: string; token?: string } };
  const nobody = await (await postForm({ form: 'supply_claim', listing: 'pine-lake-motel-huntsville', email: 'boss@pine-example.example.test', role: 'claim' })).json() as { key?: string }, known = await claimAsk.json() as { key?: string };
  check('claim: a look-alike address reads the same answer and gets no email (REQ-112)', !!known.key && Object.keys(nobody).join() === Object.keys(known).join() && nobody.key?.length === known.key?.length && sql(`select count(*) from app.notification_outbox where to_address = 'boss@pine-example.example.test'`) === '0', JSON.stringify([nobody, known]));
  const steps = (await claimPost({ token: claimPath.slice(7), open: true })).data?.go?.slice(9) ?? '', reopened = await claimPost({ token: claimPath.slice(7), open: true });
  const termsSha = sql(`select encode(sha256(convert_to(body, 'utf8')), 'hex') from app.biz_claim_terms order by version desc limit 1`);
  const one = await claimPost({ session: steps, step: 'details', name: 'Pat Sample', business: 'Pine Lake Motel' }), unowned = sql(`select count(*) from app.supply_business where customer_id is not null`);
  const last = await claimPost({ session: steps, step: 'terms', agree: true, signed: 'Pat Sample', sha256: termsSha });
  const bizSession = last.data?.token ?? '';
  check('claim: the link works once, no account before the terms, then one (REQ-112)', !!steps && !reopened.ok && one.ok && unowned === '0' && last.ok && !!bizSession && sql(`select proof from app.biz_claim where status = 'done'`) === 'site_domain', JSON.stringify([reopened, one, last]).slice(0, 400));
  const bizCookie = { headers: { cookie: `__Host-boook_guest=${bizSession}` } };
  const desk = await (await get('/account/listings', bizCookie)).text();
  check('local: the business sees its page and the request, not who asks', desk.includes('Pine Lake Motel') && desk.includes('Yes, we can do it') && !desk.includes('vera@example.test'));
  check('local: its edit, new and photo pages open; a stranger is sent to sign-in', (await get(`/account/listings/${pineItem}`, bizCookie)).status === 200 && (await get('/account/listings/new', bizCookie)).status === 200 && await redirectsTo(await get('/account/listings'), '/account/sign-in'));
  // the same in the phone app: every screen, a save, a day closed and opened, an answer, and nothing for a stranger
  const appScreen = async (path: string, token?: string) => { const r = await get(`/api/m/v1/listings/screen?path=${encodeURIComponent(path)}`, token ? { headers: { authorization: `Bearer ${token}` } } : {}); return { status: r.status, text: await r.text() }; };
  const appAct = async (d: string, p: Record<string, unknown>, token: string | null = bizSession) => { const r = await fetch(`${BASE}/api/m/v1/listings/act`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ do: d, p }) }); return { status: r.status, json: await r.json() as { ok: boolean; data?: { go?: string } } }; };
  const appBiz = await appScreen('/find/b/pine-lake-motel-huntsville');
  check('local app: a business page has its price and forms and no contact details', appBiz.status === 200 && appBiz.text.includes('From $99 a night') && appBiz.text.includes('form:supply_request') && !/5550101|info@pine/.test(appBiz.text), appBiz.text.slice(0, 200));
  check('local app: posting and a used claim link open; an unknown page is 404', (await appScreen('/post-a-listing')).status === 200 && !(await appScreen(claimPath)).text.includes('claim:open') && (await appScreen('/find/b/nope')).status === 404 && (await appScreen('/admin')).status === 404);
  check('local app: the page is a plain request with a calendar (REQ-122, REQ-140)', ['"kind":"range"', '"t":"gallery"', 'Request these dates'].every((t) => appBiz.text.includes(t)) && !/Who you rent from|"t":"steps"|Ask our team/.test(appBiz.text), appBiz.text.slice(0, 400));
  const appMine = await appScreen('/account/listings', bizSession);
  check('local: my listings say how complete each page is (REQ-122)', /% complete/.test(desk) && /% complete/.test(appMine.text));
  check('local app: my listings, new and edit open for the business, and ask a stranger to sign in', appMine.text.includes('Yes, we can do it') && !appMine.text.includes('vera@example.test') && (await appScreen('/account/listings/new', bizSession)).status === 200 && (await appScreen(`/account/listings/${pineItem}`, bizSession)).status === 200 && (await appScreen('/account/listings')).status === 401 && (await appAct('item_state', { id: pineItem, what: 'hide' }, null)).status === 401);
  const appNew = await appAct('item_save', { kind: 'boat', business: 'Sam', town: 'Barrie', region: 'ON', title: 'Pontoon boat for ten', price: '250', price_unit: 'day', capacity: '10', single: true }), newId = (appNew.json.data?.go ?? '').split('/').pop() ?? '';
  check('local app: a new listing is saved and waits for a check', appNew.status === 200 && sql(`select status || price_cents from app.supply_item where id = '${newId}'`) === 'review25000', JSON.stringify(appNew.json));
  await appAct('item_save', { kind: 'car', business: 'Sam Cars', town: 'Barrie', region: 'ON', title: '2021 sample wagon', share_ok: true });
  await runTick('supply-cars', 'supply-cars'); const carSent = feedState.cars[0] as { title?: string; agreed_text?: string; owner?: { email?: string } } | undefined;
  check('local: a posted car goes to the car partner once, with its owner and what they agreed to', feedState.cars.length === 1 && carSent?.title === '2021 sample wagon' && !!carSent.owner?.email && (carSent.agreed_text ?? '').includes('Their team contacts me') && (await appScreen('/account/listings', bizSession)).text.includes('With our car partner'), JSON.stringify(carSent));
  const heldDays = () => sql(`select count(*) from app.supply_hold where item_id = '${newId}'`);
  await appAct('days_block', { id: newId, from: future(40), to: future(42) }); const closed = heldDays();
  await appAct('days_free', { hold: sql(`select id from app.supply_hold where item_id = '${newId}'`) });
  check('local app: days close and open again', closed === '1' && heldDays() === '0');
  const askId = sql(`select id from app.supply_ask where answer is null limit 1`);
  check('local app: a yes still never shows the visitor to the business', (await appAct('answer', { ask: askId, yes: true, note: '' })).status === 200 && !/vera@example|555-0177|5550177|Vera Visitor/.test((await appScreen('/account/listings', bizSession)).text));
  // ---------------------------------------------------------------- SEO audit (acceptance 3)
  const carsBefore = await (await get('/cars-for-rent')).text();
  feedState.fleet = [['Sample Sedan', 87], ['Sample Coupe', 143]];   // a new price, a new car, and one that is gone
  // public lists are kept for 30 seconds each (page-cache.ts): start when none can still miss the businesses added above
  await new Promise((ok) => setTimeout(ok, 31_000));
  const carsAfter = await (await get('/cars-for-rent')).text();
  check('cars: a new car, a new price and a car that is gone reach the page by themselves within 31 seconds', carsBefore.includes('Sample Wagon') && carsBefore.includes('81') && !carsAfter.includes('Sample Wagon') && carsAfter.includes('Sample Coupe') && carsAfter.includes('143') && carsAfter.includes('87'));
  sql(`insert into app.supply_file_gone (storage_key) values ('supply/smoke/gone.jpg')`);
  const purge = await (await fetch(`${BASE}/api/tick?job=supply-photos`, { method: 'POST', headers: { authorization: `Bearer ${tick}` } })).json() as { ran: Array<{ ok: boolean }> };
  check('the files of dropped listing photos are deleted', purge.ran[0]?.ok === true && sql(`select count(*) from app.supply_file_gone where storage_key = 'supply/smoke/gone.jpg'`) === '0', JSON.stringify(purge));
  // ---- forms not sent and the phone box (REQ-123): one lead, one email in all, and staff see it
  const leadPost = (mark: string, o: Record<string, unknown>) => fetch(`${BASE}/api/leads`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, 'x-real-ip': '203.0.113.123', 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36' }, body: JSON.stringify({ mark, ...o }) });
  const leadTick = async () => { const r = await (await fetch(`${BASE}/api/tick?job=leads`, { method: 'POST', headers: { authorization: `Bearer ${tick}` } })).json() as { ran: Array<{ ok: boolean }> }; return r.ran[0]?.ok === true; };
  const older = (min: number) => sql(`update app.lead_capture set created_at = created_at - interval '${min} minutes', typed_at = typed_at - interval '${min} minutes' where sent_at is null`);
  const leadsOf = (e: string) => sql(`select count(*) || '|' || coalesce(min(source), '') from app.lead where email = '${e}' and merged_into is null`), finishTo = (e: string) => sql(`select count(*) from app.notification_outbox where template = 'finish_request' and to_address = '${e}'`);
  const una = randomUUID(), typed123 = await leadPost(una, { op: 'typed', form: 'contact', about: '/contact', name: 'Una Unsent', email: 'una123@example.test' });
  await leadPost(una, { op: 'typed', form: 'contact', about: '/contact', name: 'Una Unsent', email: 'una123@example.test', phone: '+1 555 010 1231' });
  const sentMark = randomUUID(); await leadPost(sentMark, { op: 'typed', form: 'contact', about: '/contact', email: 'sent123@example.test' }); await leadPost(sentMark, { op: 'sent', form: 'contact' });
  sql(`select app.unsubscribe('never123@example.test')`); await leadPost(randomUUID(), { op: 'typed', form: 'contact', about: '/contact', email: 'never123@example.test' });
  older(11); const lead1 = await leadTick(), lead2 = await leadTick();
  check('leads: a form typed and not sent becomes one lead', typed123.status === 204 && lead1 && lead2 && leadsOf('una123@example.test') === '1|unfinished_form', `${typed123.status} ${leadsOf('una123@example.test')}`);
  check('leads: a form that was sent leaves no second lead', leadsOf('sent123@example.test') === '0|', leadsOf('sent123@example.test'));
  older(60); await leadTick(); older(60); await leadTick();
  check('leads: one email in all, and none to a person who unsubscribed', finishTo('una123@example.test') === '1' && finishTo('never123@example.test') === '0' && finishTo('sent123@example.test') === '0' && leadsOf('never123@example.test') === '1|unfinished_form', `${finishTo('una123@example.test')} ${finishTo('never123@example.test')}`);
  const box = randomUUID(), badPhone = await leadPost(box, { op: 'phone', kind: 'photos', phone: '12', about: '/book/smoke-loft-one' }), okPhone = await leadPost(box, { op: 'phone', kind: 'photos', phone: '(555) 010-1232', about: '/book/smoke-loft-one', offers: false });
  check('leads: a number in the phone box is a lead at once, a wrong one is refused in words', badPhone.status === 400 && !!((await badPhone.json()) as { message?: string }).message && okPhone.status === 200 && sql(`select count(*) from app.lead where source = 'phone_box' and phone = '+15550101232'`) === '1', `${badPhone.status} ${okPhone.status}`);
  await leadPost(box, { op: 'count', kind: 'photos', e: 'shown' });
  const skips = await leadPost(randomUUID(), { op: 'count', kind: 'photos', e: 'skipped' });
  check('leads: skip is counted and makes no lead', skips.status === 204 && sql(`select skipped from app.lead_box_day`) === '1' && sql(`select count(*) from app.lead where source = 'phone_box'`) === '1');
  const appLead = await fetch(`${BASE}/api/m/v1/leads`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-real-ip': '203.0.113.124' }, body: JSON.stringify({ mark: randomUUID(), op: 'phone', kind: 'photos', phone: '5550101233', about: '/book/smoke-loft-one' }) }), appBad = await fetch(`${BASE}/api/m/v1/leads`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-real-ip': '203.0.113.124' }, body: JSON.stringify({ mark: randomUUID(), op: 'phone', kind: 'photos', phone: '12' }) });
  check('leads: the app sends the same, a wrong number is refused', appLead.status === 200 && appBad.status === 400 && sql(`select count(*) from app.lead where source = 'phone_box' and phone = '+15550101233'`) === '1', `${appLead.status} ${await appLead.text()} ${appBad.status}`);
  check('leads: a post from another site is refused', (await fetch(`${BASE}/api/leads`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://other.example.test' }, body: JSON.stringify({ mark: box, op: 'typed', form: 'contact', email: 'evil123@example.test' }) })).status >= 400 && leadsOf('evil123@example.test') === '0|');
  const unaId = sql(`select id from app.lead where email = 'una123@example.test'`), leadDesk = { headers: { cookie: `__Host-boook_staff=${await seal(newSession({ sid: randomUUID(), sub: sql(`select id from app.staff where email = 'guest_support.widgets@example.test'`), role: 'guest_support', functions: [], aal: 'aal2', sfa: Math.floor(Date.now() / 1000), mv: 1 }), sessionSecret)}` } },
    leadList = await (await get('/staff/leads', leadDesk)).text(), leadPage = await (await get(`/staff/leads/${unaId}`, leadDesk)).text();
  check('leads: the staff list and the lead page say what happened', leadList.includes('Una Unsent') && leadList.includes('Available') && leadList.includes('data-testid="box-report"') && leadPage.includes('data-testid="typed"') && leadPage.includes('una123@example.test') && leadPage.includes('Take this lead'));
  const watch = await (await fetch(`${BASE}/api/tick?job=fleet-watch`, { method: 'POST', headers: { authorization: `Bearer ${tick}` } })).json() as { ran: Array<{ ok: boolean }> };
  check('cars: the watch agrees that the pages show the feed', watch.ran[0]?.ok === true, JSON.stringify(watch));
  const audit = await runAudit({ base: BASE, siteTypes: ['Organization', 'WebSite'], noindexPaths: ['/staff', '/admin', `/my-request/${rj.token}`], mustDisallow: ['/admin', '/staff', '/api/', '/internal/'],
    rulesFor: (p) => (p === '/' ? {} : { requireTypes: ['BreadcrumbList'] }) });
  for (const p of audit.problems) check(`seo: ${p.where} ${p.message}`, false);
  check(`seo audit: ${audit.pages} pages, ${audit.sitemapUrls} sitemap URLs, no problems`, audit.problems.length === 0 && audit.pages >= 12);
  // ---- the SEO grid (REQ-024): built on demand from the tables and the world place files in the standalone build
  const gBase = await get('/stays/condo/2-bedroom/monthly/parking'); const gBaseHtml = await gBase.text();
  check('grid: a base page is 200, indexable, with its canonical', gBase.status === 200 && !/noindex/.test(gBaseHtml) && gBaseHtml.includes(`rel="canonical" href="${BASE}/stays/condo/2-bedroom/monthly/parking"`));
  const gTo = await get('/stays/condo/in/canada-ontario-toronto'); const gToHtml = await gTo.text();
  check('grid: a base page in Toronto is indexable and names the Greater Toronto Area', gTo.status === 200 && !/noindex/.test(gToHtml) && gToHtml.includes('Greater Toronto Area'));
  check('grid: a place page carries the sourced data cards', gToHtml.includes('Weather through the year') && gToHtml.includes('Sources:'));
  const gFar = await get('/stays/house/for/family/in/canada-ontario-ottawa'); const gFarHtml = await gFar.text();
  check('grid: a use case in a place not yet served is 200, offered to search, coming soon', gFar.status === 200 && !/noindex/.test(gFarHtml) && gFarHtml.includes('coming soon'));
  check('grid: an unknown combination is 404', (await get('/stays/condo/nope')).status === 404 && (await get('/stays/condo/in/nowhere-land')).status === 404);
  for (const path of ['/boats/jet-ski/up-to-6/half-day/life-jackets/in/canada-ontario-toronto', '/cars/suv/weekly/winter-tires/in/canada-ontario-toronto', '/car-models/toyota-rav4/in/canada-ontario-toronto', '/chauffeur/airport-transfer/suv/in/canada-ontario-toronto', '/host/pontoon/insurance/in/canada-ontario-toronto', '/host', '/boats', '/cars', '/car-models', '/chauffeur']) {
    const r = await get(path); check(`grid family: ${path} is 200`, r.status === 200);
  }
  const gIdx = await (await get('/sitemap-grid.xml')).text();
  check('grid: the sitemap index lists every kind of page', ['base', 'places', 'core', 'deep', 'for', 'fordeep', 'areas'].every((k) => gIdx.includes(`/sitemaps/${k}-1.xml<`)) && (gIdx.match(/<loc>/g) ?? []).length > 7_000);
  const core1 = await (await get('/sitemaps/core-1.xml')).text();
  check('grid: a sitemap file holds 50,000 addresses', (core1.match(/<loc>/g) ?? []).length === 50_000);
  const gAlias = await get('/stays/condominium/any-size/in/canada-ontario-toronto');
  check('grid: another way of writing a page moves to it', gAlias.status === 308 && (gAlias.headers.get('location') ?? '').endsWith('/stays/condo/in/canada-ontario-toronto'), `${gAlias.status} ${gAlias.headers.get('location')}`);
  const drawn = await browserTool('node', ['node_modules/@almash/kit/bin/sitemap-check.mjs', BASE, '--per-kind=4'], {});
  check('random pages of every sitemap file answer 200, say index and name themselves (almash REQ-134)', drawn.code === 0, drawn.out.trim().split('\n').slice(0, 8).join(' | '));
  const gTwin = await (await get('/stays/loft/in/canada-ontario-toronto')).text();
  check('a grid page links to the page with our own places for the same words, and both are offered', !/noindex/.test(gTwin) && gTwin.includes('href="/rentals/loft/toronto"') && !/noindex/.test(bodies.get('/rentals/loft/toronto')!));
  const gBoat = await (await get('/boats/pontoon/in/canada-ontario-toronto')).text();
  check('grid: a page in a place shows real local businesses and links to their page', /href="\/find\/b\//.test(gBoat) && /href="\/find\/boats/.test(gBoat));
  check('grid: a file past the end is 404 and robots lists the grid sitemap', (await get('/sitemaps/core-99999.xml')).status === 404 && (await (await get('/robots.txt')).text()).includes('sitemap-grid.xml'));
  // ---- the cross-sell QR (REQ-026): the listing carries the code, a scan and a click are counted against the property
  check('qr: the listing page carries its code', (await (await get('/book/smoke-loft-one')).text()).includes('data-testid="listing-qr"'));
  const qrPage = await get('/q/smoke-loft-one'); const qrHtml = await qrPage.text();
  check('qr: a scan opens the three choices, noindex', qrPage.status === 200 && /noindex/.test(qrHtml) && ['Car rentals', 'Boat and jet ski rentals', 'Chauffeur service'].every((t) => qrHtml.includes(t)));
  const qrGo = await get('/go/boats?p=smoke-loft-one');
  check('qr: a click is a 307 and counted', qrGo.status === 307 && sql(`select count(*) from app.referral_event where kind = 'click' and service = 'boats'`) === '1' && sql(`select count(*) from app.referral_event where kind = 'scan'`) === '1');
  check('qr: an unknown service is 404 and an unknown property goes to the services page', (await get('/go/drugs')).status === 404 && (await get('/q/no-such-place')).status === 307 && (await get('/services')).status === 200);
  sql(`update app.city set active = false where id = 'toronto'`);
  await new Promise((r) => setTimeout(r, 31_000));   // the public read cache holds 30 seconds
  // the public read cache serves its last good copy once while it refreshes, so ask until the refreshed copy arrives
  let sitemapAfter = await (await get('/sitemap.xml')).text();
  let cityGone = await is404(await get('/rentals/loft/toronto'));
  for (let i = 0; i < 10 && (sitemapAfter.includes('/rentals/') || !cityGone); i++) {
    await new Promise((r) => setTimeout(r, 3_000));
    sitemapAfter = await (await get('/sitemap.xml')).text(); cityGone = await is404(await get('/rentals/loft/toronto'));
  }
  check('turning a city off removes its pages from the sitemap and answers 404, data kept', !sitemapAfter.includes('/rentals/') && cityGone && Number(sql(`select count(*) from app.listing where city_id = 'toronto'`)) >= 3,
    `sitemap rentals: ${(sitemapAfter.match(/<loc>[^<]*\/rentals\/[^<]*<\/loc>/g) ?? []).slice(0, 3).join(' ')}; city 404: ${cityGone}; listings: ${sql(`select count(*) from app.listing where city_id = 'toronto'`)}`);

  // ---------------------------------------------------------------- break-glass with the hub away
  await hubClose?.().catch(() => undefined); hubClose = null;
  const { scryptSync } = await import('node:crypto'); const { codeAt } = await import('@almash/kit/src/auth/totp.ts');
  const salt = Buffer.from('smoke-salt-16-by'), secret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
  sql(`select app.local_admin_set('scrypt$32768$${salt.toString('base64url')}$${scryptSync('smoke-pass-phrase', salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }).toString('base64url')}', '${secret}', true)`);
  const bgPost = (password: string, code: string) => fetch(`${BASE}/break-glass/sign-in`, { method: 'POST', redirect: 'manual', headers: { origin: BASE, 'content-type': 'application/x-www-form-urlencoded', 'x-real-ip': '203.0.113.21' }, body: `password=${password}&code=${code}` });
  const wrong = await bgPost('not-the-password', codeAt(secret));
  check('break-glass refuses a wrong password', wrong.status === 303 && !wrong.headers.get('set-cookie'));
  const good = await bgPost('smoke-pass-phrase', codeAt(secret));
  const bgCookie = (good.headers.getSetCookie().find((c) => c.startsWith('__Host-boook_staff=')) ?? '').split(';')[0]!;
  check('with the hub away the owner signs in with password and code', good.status === 303 && !!bgCookie, `${good.status} ${good.headers.get('location')}`);
  check('the break-glass session opens Admin, and its use is audited and alerted', (await get('/admin/health', { headers: { cookie: bgCookie } })).status === 200 && sql(`select count(*) from app.audit_log where action = 'break_glass_sign_in'`) === '1' && Number(sql(`select count(*) from app.alert where ref like 'breakglass:%'`)) >= 1);

  // ---------------------------------------------------------------- the live settings: production mode, no bot check key, no card keys
  await new Promise<void>((r) => { server!.once('exit', () => r()); server!.kill('SIGTERM'); });
  const files = mkdtempSync(join(tmpdir(), 'boook-live-files-'));
  await startSite({ APP_ENV: 'production', PAYMENTS_PROVIDER: 'airwallex', LOCAL_FILES_DIR: files, AIRWALLEX_CLIENT_ID: 'smoke', AIRWALLEX_API_KEY: 'smoke', AIRWALLEX_WEBHOOK_SECRET: 'smoke-hook', AIRWALLEX_STUB_FILE: join(files, 'airwallex.json'), NODE_OPTIONS: `--import ${new URL('./airwallex-stub.mjs', import.meta.url).href}` });
  // Airwallex's messages: a dispute and a refund it could not send, signed, through the route, and read back from the database
  sql(`insert into app.payment (booking_id, kind, amount_cents, status, provider, provider_ref, payment_intent, settled_at) select id, k, 1000, 'succeeded', 'airwallex', r, 'int_smoke', now() from (select id from app.booking order by placed_at limit 1) b, (values ('stay', 'int_smoke'), ('refund', 'rfd_smoke')) v(k, r)`);
  const awxHook = async (name: string, id: string, secret = 'smoke-hook') => { const body = JSON.stringify({ id: `evt_${id}`, name, data: { object: { id, payment_intent_id: 'int_smoke' } } }), at = String(Date.now());
    return (await fetch(`${BASE}/api/webhooks/airwallex`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-timestamp': at, 'x-signature': await signAirwallexWebhook(body, at, secret) }, body })).status; };
  check('card messages: a wrong signature is refused and records nothing', (await awxHook('refund.failed', 'rfd_smoke', 'other')) === 400 && sql(`select status from app.payment where provider_ref = 'rfd_smoke'`) === 'succeeded');
  check('card messages: a refund the bank could not send is recorded and goes to Finance once', (await awxHook('refund.failed', 'rfd_smoke')) === 200 && (await awxHook('refund.failed', 'rfd_smoke')) === 200 && sql(`select y.status || (select count(*) from app.todo t where t.ref = 'refundfail:' || y.id) from app.payment y where provider_ref = 'rfd_smoke'`) === 'failed1');
  check('card messages: a dispute opens one To do for Finance', (await awxHook('payment_dispute.requires_response', 'dsp_smoke')) === 200 && (await awxHook('payment_dispute.requires_response', 'dsp_smoke')) === 200 && sql(`select count(*) from app.todo where ref = 'dispute:airwallex:dispute:dsp_smoke'`) === '1');
  // REQ-1309: a card page opened again. A signed stay, its card page now, hours later, cancelled, at the bank and paid
  sql(`update app.setting set value = 'true' where key = 'payments_enabled'`);
  const cardStay = sql(`with b as (select (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'smoke-loft-three', 'check_in', current_date + 40, 'check_out', current_date + 43, 'guests', 1, 'name', 'Card Again', 'email', 'card.again@example.test'), 'visitor-card-again', 'rk-card-again') ->> 'booking_id')::uuid as id) select id from b`);
  const cardOffer = door('staff_do', 'offer_send', { id: cardStay }).offer_token!;
  sql(`select app.offer_sign('${cardOffer}', 'Card Again', true, 'smoke', 'data:image/png;base64,' || repeat('A', 300))`);
  type Card = { id: string; status: string; created_at: string; amount: number; metadata: Record<string, string> };
  const awxFile = join(files, 'airwallex.json'), cards = () => JSON.parse(readFileSync(awxFile, 'utf8')) as Card[];
  const card = (id: string, to: Partial<Card>) => writeFileSync(awxFile, JSON.stringify(cards().map((x) => (x.metadata.payment_id === id && x.status !== 'CANCELLED' ? { ...x, ...to } : x))));
  const openCards = () => cards().filter((x) => x.status.startsWith('REQUIRES_')).length;
  const startCard = async () => ((await (await fetch(`${BASE}/api/m/v1/offers/${cardOffer}/pay`, { method: 'POST', headers: { 'x-boook-build': '99' } })).json()) as { data: { pay: { payment_id: string } } }).data.pay.payment_id;
  const cardPage = async (id: string) => { const r = await get(`/pay/card/${id}?offer=${cardOffer}`); return { status: r.status, to: r.headers.get('location') ?? '', html: visibleText(await r.text()) }; };
  const cardA = await startCard(), pageA = await cardPage(cardA), owedCents = Number(sql(`select app.booking_balance_cents('${cardStay}')`));
  check('card page: the form asks for what the database says is owed', pageA.status === 200 && /Pay \$/.test(pageA.html) && !/payment is done/i.test(pageA.html) && Math.round(cards()[0]!.amount * 100) === owedCents, `${pageA.status} ${pageA.html.slice(0, 200)}`);
  card(cardA, { created_at: new Date(Date.now() - 3 * 3_600_000).toISOString() }); sql(`update app.payment set created_at = now() - interval '3 hours' where id = '${cardA}'`);
  const again = await cardPage(cardA), cardB = /\/pay\/card\/([0-9a-f-]{36})/.exec(again.to)?.[1] ?? cardA, pageB = await cardPage(cardB);
  check('card page: opened again three hours later the guest can pay, and one payment is open', pageB.status === 200 && /Pay \$/.test(pageB.html) && !/payment is done/i.test(pageB.html) && openCards() === 1, `${again.status} ${again.to} ${pageB.status} ${JSON.stringify(cards().map((x) => x.status))}`);
  sql(`update app.booking set status = 'cancelled', cancelled_at = now() where id = '${cardStay}'`);
  const shut = await cardPage(cardB);
  check('card page: a cancelled stay takes no money, also while the card form still works', shut.status === 200 && /stay is cancelled/i.test(shut.html) && !/Pay \$/.test(shut.html) && openCards() === 0, shut.html.slice(0, 300));
  sql(`update app.booking set status = 'accepted', cancelled_at = null where id = '${cardStay}'`);
  const cardC = await startCard();
  card(cardC, { status: 'PENDING' }); const waiting = await cardPage(cardC), made = cards().length;
  check('card page: at the bank there is no form and no second payment', /being checked/i.test(waiting.html) && !/Pay \$/.test(waiting.html) && made === cards().length);
  card(cardC, { status: 'SUCCEEDED' }); const paidPage = await cardPage(cardC); await cardPage(cardC);
  check('card page: paid says done and is recorded once, with no message from the bank', /payment is done/i.test(paidPage.html) && sql(`select k.status || (select count(*) from app.payment y where y.booking_id = k.id and y.status = 'succeeded') from app.booking k where k.id = '${cardStay}'`) === 'confirmed1', paidPage.html.slice(0, 200));
  const after = await cardPage(cardA);
  check('card page: the first link of a paid stay says it is paid and opens nothing', (cardA === cardC ? /payment is done/i.test(after.html) : after.to.endsWith(`/offer/${cardOffer}?paid=1`)) && openCards() === 0, `${after.status} ${after.to}`);
  // the price changes after payment: a form of the old amount never takes it, and one form is open
  sql(`update app.setting set value = 'true' where key = 'payments_enabled'`);
  door('staff_do', 'price_change', { id: cardStay, op: 'add', label: 'Extra bed', amount: '40' });
  const cardD = await startCard(); door('staff_do', 'price_change', { id: cardStay, op: 'amount', line: sql(`select (n - 1) || ':' || (l ->> 'amount_cents') from app.offer o, jsonb_array_elements(o.quote -> 'lines') with ordinality z(l, n) where o.booking_id = '${cardStay}' and o.status = 'accepted' and l ->> 'code' = 'extra'`), amount: '25' });
  const oldForm = await cardPage(cardD), cardE = /\/pay\/card\/([0-9a-f-]{36})/.exec(oldForm.to)?.[1] ?? '';
  check('card page: after a price change the old link goes to the new amount, and one form is open', cardE !== '' && cardE !== cardD && openCards() === 1 && Math.round(cards().find((x) => x.metadata.payment_id === cardE)!.amount * 100) === Number(sql(`select app.booking_balance_cents('${cardStay}')`)), `${oldForm.status} ${oldForm.to} ${openCards()}`);
  // REQ-112: the card refused the deposit hold; the guest places it with another card, held and never charged
  sql(`insert into app.payment (booking_id, kind, method, amount_cents, status, provider, note, settled_at) select id, 'deposit_hold', 'card', 50000, 'failed', 'airwallex', 'refused', now() from app.booking where id = '${cardStay}'`);
  const holdLink = await get(`/account-link/${(JSON.parse(sql(`select app.account_link_start('card.again@example.test')`)) as { token: string }).token}`);
  const holdCookie = (holdLink.headers.getSetCookie().find((c) => c.startsWith('__Host-boook_guest=')) ?? '').split(';')[0]!, holdNo = sql(`select number from app.booking where id = '${cardStay}'`);
  const holdStay = async () => visibleText(await (await get(`/account/stays/${holdNo}`, { headers: { cookie: holdCookie } })).text());
  const refusedStay = await holdStay(), holdAsk = await (await fetch(`${BASE}/api/m/v1/stays/${holdNo}/deposit`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-boook-build': '99', authorization: `Bearer ${holdCookie.split('=').slice(1).join('=')}` }, body: JSON.stringify({ how: 'other' }) })).json() as { data?: { url: string } };
  const holdUrl = holdAsk.data?.url ?? '', holdId = /\/pay\/card\/([0-9a-f-]{36})/.exec(holdUrl)?.[1] ?? '', holdPage = visibleText(await (await get(holdUrl)).text()), held = cards().find((x) => x.metadata.payment_id === holdId) as (Card & { capture_method?: string; payment_method_options?: unknown }) | undefined;
  check('deposit: a refused hold asks the guest for another card, and the page holds and never charges', /refused/i.test(refusedStay) && /Use another card/.test(refusedStay) && /held on your card and not charged/.test(holdPage) && JSON.stringify(held ?? {}).includes('deposit_hold') && !/"auto_capture":true/.test(JSON.stringify(held ?? {})), `${JSON.stringify(holdAsk)} ${JSON.stringify(held)} ${holdPage.slice(0, 200)}`);
  // what is owed and the deposit hold are two boxes with two amounts; neither is in the other, before and after the hold
  const stayBox = async (id: string) => { const h = await (await get(`/account/stays/${holdNo}`, { headers: { cookie: holdCookie } })).text(), i = h.indexOf(`data-testid="${id}"`); return i < 0 ? '' : visibleText(`<p ${h.slice(i, h.indexOf('</section>', i))}`); };
  const leftNow = () => `$${(Number(sql(`select app.booking_balance_cents('${cardStay}')`)) / 100).toFixed(2)}`, left = leftNow(), owedBox = await stayBox('owed'), holdBox = await stayBox('stay-deposit');
  check('still to pay and the deposit: each amount in its own box, and what is left is not said again', left !== '$0.00' && owedBox.includes(left) && !owedBox.includes('$500.00') && holdBox.includes('$500.00') && !holdBox.includes(left) && !refusedStay.includes(`${left} is left`), `${left} | ${owedBox} | ${holdBox}`);
  card(holdId, { status: 'REQUIRES_CAPTURE' }); await get(holdUrl); await get(holdUrl);
  check('still to pay: a held deposit does not count as paid', owedBox !== '' && (await stayBox('owed')) === owedBox && leftNow() === left);
  check('deposit: the held card is recorded once and the stay asks for nothing more', sql(`select string_agg(status, ',' order by created_at) from app.payment where booking_id = '${cardStay}' and kind = 'deposit_hold'`) === 'failed,held' && !/Use another card/.test(await holdStay()));
  const form = (origin: string | null) => fetch(`${BASE}/api/capture`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-real-ip': '203.0.113.77', ...(origin ? { origin } : {}) }, body: JSON.stringify({ form: 'contact', name: 'Live Mode', email: 'live.mode@example.test', message: 'A question from the live settings run.' }) });
  const ownForm = await form(BASE);
  check('live settings: a form from our own page is taken while the bot check has no key', ownForm.status === 200, `${ownForm.status} ${await ownForm.text()}`);
  check('live settings: a form from nowhere is refused', (await form(null)).status === 400 && (await form('https://other.example.test')).status === 403);
  check('live settings: there is no test payment page', (await get(`/pay/test/${prop.id}?offer=${'a'.repeat(40)}`)).status === 404);
  const liveUp = new FormData(); liveUp.set('listing_id', prop.id); liveUp.append('photos', new Blob([jpg], { type: 'image/jpeg' }), 'live.jpg');
  const kept = await fetch(`${BASE}/api/owner/photo`, { method: 'POST', redirect: 'manual', headers: { cookie: ownerCookie, origin: BASE }, body: liveUp });
  const lastPhoto = sql(`select id from app.listing_photo where listing_id = '${prop.id}' order by created_at desc, sort desc limit 1`);
  check('live settings: an upload lands in the kept folder and opens again', (kept.headers.get('location') ?? '').includes('ok=1') && readdirSync(files, { recursive: true }).some((f) => String(f).endsWith('.jpg')) && (await asOwner(`/api/photos/${lastPhoto}`)).status === 200, kept.headers.get('location') ?? '');
  check('live settings: the break-glass session still opens Admin and a visitor gets the site', (await get('/admin/health', { headers: { cookie: bgCookie } })).status === 200 && (await get('/')).status === 200 && (await get('/account/sign-in')).status === 200);
  rmSync(files, { recursive: true, force: true });
}

main().catch((e) => { check('the smoke run completed', false, String(e instanceof Error ? e.stack : e)); }).finally(async () => {
  server?.kill('SIGTERM'); feed?.close(); await hubClose?.().catch(() => undefined);
  const failed = results.filter((r) => !r.ok);
  console.log(`\nsmoke: ${results.length - failed.length} passed, ${failed.length} failed`);
  process.exit(failed.length ? 1 : 0);
});
