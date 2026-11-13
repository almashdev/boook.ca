// The smoke, contract, SEO and end-to-end run against the built server (the local stand-in for the CI steps after
// `next build`): a fresh database, a fake hub, the real server on PORT, then every R1 acceptance item over HTTP.
//   npm run build && npm run test:smoke
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { FakeHub } from '../../packages/kit/src/sso/fake-hub.ts';
import { runConformance } from '../../packages/kit/src/internal/conformance.ts';
import { signRequest } from '../../packages/kit/src/internal/sign.ts';
import { runAudit } from '../../packages/kit/src/seo/audit.ts';
import { lintCopy, visibleText } from '../../packages/kit/src/lint/copy-rules.ts';
import { negativeHits } from '../../packages/kit/src/seo/copy-lint.ts';

const PORT = Number(process.env.SMOKE_PORT ?? 3106), BASE = `http://localhost:${PORT}`;
const PG = { PGHOST: process.env.PGHOST ?? '127.0.0.1', PGPORT: process.env.PGPORT ?? '55406', PGUSER: process.env.PGUSER ?? 'postgres' };
const DB = 'boook_smoke';
const sql = (q: string): string => execFileSync('psql', ['-Atq', '-v', 'ON_ERROR_STOP=1', '-d', DB, '-c', q], { env: { ...process.env, ...PG }, encoding: 'utf8' }).trim();
const results: Array<{ name: string; ok: boolean; detail?: string }> = [];
const check = (name: string, ok: boolean, detail?: string) => { results.push({ name, ok, detail: ok ? undefined : detail }); if (!ok) console.log(`FAIL ${name}${detail ? `  (${detail})` : ''}`); };
const get = (path: string, init: RequestInit = {}) => fetch(BASE + path, { redirect: 'manual', ...init });
const future = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

let server: ChildProcess | null = null;
let hubClose: (() => Promise<void>) | null = null;
async function main() {
  // ---------------------------------------------------------------- database
  execFileSync('bash', ['scripts/db-reset.sh', DB], { env: { ...process.env, ...PG }, stdio: 'ignore' });
  sql(`insert into app.area (id, city_id, name) values ('king-west', 'toronto', 'King West');
       insert into app.listing (slug, category, title, description, location_label, city_id, area_id, price_cents, monthly_price_cents, price_unit, property_type, max_guests, bedrooms, beds, baths, amenities, exact_address, images) values
       ('smoke-loft-one', 'property', 'Smoke Loft One', 'A bright two bedroom loft with tall windows, a full kitchen and a quiet desk for work.', 'King West', 'toronto', 'king-west', 20000, 420000, 'night', 'loft', 4, 2, 2, 1, '{wifi,parking,workspace}', '77 Hidden Mews Unit 9', '[]'),
       ('smoke-loft-two', 'property', 'Smoke Loft Two', 'A three bedroom corner loft with a gym in the building and room for five guests.', 'King West', 'toronto', 'king-west', 26000, 510000, 'night', 'loft', 5, 3, 3, 2, '{wifi,gym}', '78 Hidden Mews', '[]'),
       ('smoke-loft-three', 'property', 'Smoke Loft Three', 'A compact one bedroom loft for two, steps from transit, with fast wifi.', 'King West', 'toronto', 'king-west', 18000, 380000, 'night', 'loft', 2, 1, 1, 1, '{wifi}', '79 Hidden Mews', '[]');`);
  const adminId = randomUUID();

  // ---------------------------------------------------------------- fake hub and the server
  const hub = await FakeHub.create();
  const hubSrv = await hub.listen({ staff: { id: adminId, email: 'ada.admin@example.test', name: 'Ada Admin', role: 'admin', aal: 'aal2' }, redirects: { boook: `${BASE}/sso/callback` } });
  hubClose = hubSrv.close;
  const key = { id: 'hub-to-boook-test', secret: randomBytes(32).toString('hex') }, other = { id: 'hub-to-other-test', secret: randomBytes(32).toString('hex') };
  const tick = randomBytes(24).toString('hex'), link = randomBytes(24).toString('hex');
  server = spawn(process.execPath, ['scripts/serve.mjs'], { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, PORT: String(PORT), HOSTNAME: '127.0.0.1', APP_ENV: 'test', APP_URL: BASE, DATA_BACKEND: 'postgres',
    DATABASE_URL: `postgres://boook_app:local-only@${PG.PGHOST}:${PG.PGPORT}/${DB}`, HUB_PUBLIC_URL: hubSrv.url, HUB_INTERNAL_URL: hubSrv.url, SESSION_SECRET: randomBytes(32).toString('hex'), SSO_AUDIENCE: 'boook',
    INTERNAL_KEY_ID: key.id, INTERNAL_KEY_SECRET: key.secret, HUB_KEY_ID: 'boook-to-hub-test', HUB_KEY_SECRET: randomBytes(32).toString('hex'), TICK_SECRET: tick, LINK_SIGNING_KEY: link, VISITOR_SALT: 'smoke', INDEXNOW_KEY: '' } });
  for (let i = 0; i < 60; i++) { try { if ((await get('/api/health')).status) break; } catch { await new Promise((r) => setTimeout(r, 500)); } }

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
  const pages = ['/', '/book', '/owners', '/contact', '/terms', '/privacy', '/careers', '/rentals', '/book/smoke-loft-one', '/rentals/loft/toronto', '/rentals/loft/king-west', '/rentals/loft/monthly/toronto', '/robots.txt', '/sitemap.xml', '/llms.txt', '/llms-full.txt', '/og?title=Test'];
  const bodies = new Map<string, string>();
  for (const p of pages) { const r = await get(p); bodies.set(p, r.headers.get('content-type')?.startsWith('image') ? '' : await r.text()); check(`GET ${p} answers 200`, r.status === 200, `got ${r.status}`); }
  for (const [from, to] of [['/for-owners', '/owners'], ['/for-vehicles', '/owners'], ['/for-investors', '/owners'], ['/concierge', '/book'], ['/about', '/contact'], ['/calculator', '/#calculator']] as const) {
    const r = await get(from); check(`redirect ${from} is kept`, [301, 302, 307, 308].includes(r.status) && (r.headers.get('location') ?? '').endsWith(to), `${r.status} ${r.headers.get('location')}`); }
  for (const p of ['/nope', '/book/no-such-place', '/rentals/castle/toronto', '/rentals/loft/atlantis', '/rentals/villa/toronto', '/my-request/' + 'a'.repeat(40)]) check(`missing page ${p} answers 404`, (await get(p)).status === 404);
  const sample = sql(`select slug from app.listing where is_sample order by slug limit 1`);
  const sampleHtml = await (await get(`/book/${sample}`)).text();
  check('a sample listing page is labelled and noindex', /Sample listing/.test(sampleHtml) && /<meta name="robots" content="noindex/.test(sampleHtml));
  check('samples are not in the sitemap; real listings and gated place pages are', !bodies.get('/sitemap.xml')!.includes(sample) && bodies.get('/sitemap.xml')!.includes('/book/smoke-loft-one') && bodies.get('/sitemap.xml')!.includes('/rentals/loft/toronto'));
  // acceptance 5: no exact address anywhere public
  check('no exact address on any public page or in page source', [...bodies.values(), sampleHtml].every((b) => !/Hidden Mews|exact_address/i.test(b)));
  // copy: no long dashes, positive wording on the search pages
  const dash = [...bodies.entries()].filter(([p, b]) => !p.includes('.') && lintCopy(visibleText(b)).length > 0).map(([p, b]) => `${p}: ${lintCopy(visibleText(b))[0]!.excerpt}`);
  check('no long dashes in page copy', dash.length === 0, dash.slice(0, 3).join(' | '));
  const neg = ['/book', '/rentals', '/rentals/loft/toronto', '/book/smoke-loft-one'].flatMap((p) => negativeHits(visibleText(bodies.get(p)!).replace(/<[^>]+>/g, ' ')).map((x) => `${p}: ${x.phrase}`));
  check('search pages use positive wording', neg.length === 0, neg.slice(0, 3).join(' | '));

  // ---------------------------------------------------------------- acceptance 1: a stay request
  const post = (body: unknown, headers: Record<string, string> = {}) => fetch(`${BASE}/api/capture`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, 'x-forwarded-for': '203.0.113.7', ...headers }, body: JSON.stringify(body) });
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
  check('concierge partner form makes a lead', (await post({ form: 'concierge_partner', name: 'Pat Partner', email: 'pat@example.test', message: 'Boats', detail: { business: 'Pat Boats' } })).status === 200 && sql(`select detail ->> 'business' from app.lead where email = 'pat@example.test'`) === 'Pat Boats');
  // prize game
  const g = await fetch(`${BASE}/api/game`, { method: 'POST', headers: { origin: BASE, 'x-forwarded-for': '203.0.113.9', 'user-agent': 'smoke' } }); const gj = await g.json() as { play_id?: string; prize?: string };
  check('prize game: the server draws a prize', g.status === 200 && !!gj.play_id && /off/.test(gj.prize ?? ''), JSON.stringify(gj));
  const claim = await post({ form: 'game_claim', name: 'Wynn', email: 'wynn@example.test', detail: { play_id: gj.play_id } }, { 'x-forwarded-for': '203.0.113.9', 'user-agent': 'smoke' });
  check('prize claim returns a code and queues the branded email', claim.status === 200 && /^BOOOK-/.test(((await claim.json()) as { code: string }).code) && sql(`select count(*) from app.notification_outbox where to_address = 'wynn@example.test' and subject like 'Your BOOOK prize%'`) === '1');
  // beacon, tick, unsubscribe
  await fetch(`${BASE}/api/track`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, 'x-forwarded-for': '203.0.113.7', 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/130 Safari/537.36' }, body: JSON.stringify({ k: 'page_view', path: '/book', ref: 'https://www.google.com/search?q=x' }) });
  check('first-party beacon stores a page view', sql(`select count(*) from app.visitor_signal where path = '/book' and referrer = 'www.google.com'`) === '1');
  check('tick is closed without the secret', (await fetch(`${BASE}/api/tick`, { method: 'POST' })).status === 404);
  const t = await fetch(`${BASE}/api/tick`, { method: 'POST', headers: { authorization: `Bearer ${tick}` } });
  check('tick runs the jobs with the secret', t.status === 200 && ((await t.json()) as { ran: Array<{ ok: boolean }> }).ran.every((j) => j.ok));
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
  const bookingId = sql(`select id from app.booking limit 1`), leadId = sql(`select id from app.lead where email = 'olive@example.test'`), listingId = sql(`select id from app.listing where slug = 'smoke-loft-one'`);
  // the crawl as a signed-in admin: every portal page
  for (const p of ['/staff', '/staff/requests', `/staff/requests/${bookingId}`, '/staff/calendar', '/staff/leads', `/staff/leads/${leadId}`, '/staff/phone', '/staff/visitors', '/staff/alerts', '/staff/activity', '/admin/listings', `/admin/listings/${listingId}`, '/admin/listings/new', '/admin/settings', '/admin/seo', '/admin/email', '/admin/staff']) {
    const r = await as(p); const b = await r.text(); check(`portal ${p.replace(/[0-9a-f-]{36}/, ':id')} answers 200`, r.status === 200 && b.includes('<h1'), `got ${r.status}`); }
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
  // revoke
  await signed('POST', '/internal/v1/staff/revoke', { sid });
  check('a session the hub revoked is refused at once', (await as('/staff')).status === 307);

  // ---------------------------------------------------------------- SEO audit (acceptance 3)
  const audit = await runAudit({ base: BASE, siteTypes: ['Organization', 'WebSite'], noindexPaths: ['/staff', '/admin', `/book/${sample}`, `/my-request/${rj.token}`], mustDisallow: ['/admin', '/staff', '/api/', '/internal/'],
    rulesFor: (p) => (p === '/' ? {} : { requireTypes: ['BreadcrumbList'] }) });
  for (const p of audit.problems) check(`seo: ${p.where} ${p.message}`, false);
  check(`seo audit: ${audit.pages} pages, ${audit.sitemapUrls} sitemap URLs, no problems`, audit.problems.length === 0 && audit.pages >= 12);
  sql(`update app.city set active = false where id = 'toronto'`);
  await new Promise((r) => setTimeout(r, 31_000));   // the public read cache holds 30 seconds
  check('turning a city off removes its pages from the sitemap and answers 404, data kept', !(await (await get('/sitemap.xml')).text()).includes('/rentals/') && (await get('/rentals/loft/toronto')).status === 404 && sql(`select count(*) from app.listing where city_id = 'toronto'`) === '3');
}

main().catch((e) => { check('the smoke run completed', false, String(e instanceof Error ? e.stack : e)); }).finally(async () => {
  server?.kill('SIGTERM'); await hubClose?.().catch(() => undefined);
  const failed = results.filter((r) => !r.ok);
  console.log(`\nsmoke: ${results.length - failed.length} passed, ${failed.length} failed`);
  process.exit(failed.length ? 1 : 0);
});
