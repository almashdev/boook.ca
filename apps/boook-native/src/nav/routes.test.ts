import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { androidLinks, type LinkData } from './android-links.ts';
import { isSignInLink, routeFor } from './routes.ts';

const ID = '11111111-2222-4333-8444-555555555555', KEY = 'a'.repeat(64);
const fill = (p: string) => p.replace('[id]/[key]', `${ID}/${KEY}`).replace('stays/[number]', 'stays/BK-10001').replace('[id]', ID).replace('[slug]', 'loft-one').replace('[token]', 'b'.repeat(40)).replace('[...slug]', 'one/two').replace('[type]', 'loft').replace('[place]', 'toronto');
const parity = JSON.parse(String(readFileSync(fileURLToPath(new URL('../../parity.json', import.meta.url).href)))) as Record<string, string>;

test('a link to the guide or the figures opens that part', () => {
  const id = '11111111-1111-4111-8111-111111111111';
  assert.deepEqual(routeFor('/account/stays/BK-10001/guide'), { name: 'Stay', params: { number: 'BK-10001', at: 'guide' } });
  assert.deepEqual(routeFor('/owner/performance'), { name: 'Portal', params: { portal: 'owner', screen: 'home', at: 'performance' } });
  assert.deepEqual(routeFor(`/owner/properties/${id}/guide`), { name: 'Portal', params: { portal: 'owner', screen: 'property', id, at: 'guide' } });
});

test('every page of the site has a link that opens its own native screen', () => {
  for (const [path, screen] of Object.entries(parity)) {
    if (screen.startsWith('none')) continue;
    const r = routeFor(fill(path));
    assert.ok(r && 'name' in r, `${path} opens nothing`);
    const want = path === '/' || path === '/book' ? null : screen.startsWith('Staff') ? 'StaffPage' : path === '/break-glass' ? 'BreakGlass' : screen.startsWith('Admin') ? 'AdminPage' : /^(Account|Owner|Investor|Partner)/.test(screen) ? (screen === 'AccountStay' ? 'Stay' : 'Portal') : screen === 'PageScreen' ? 'Page' : 'Flows';
    if (want) assert.ok(r.name.startsWith(want), `${path} (${screen}) opens ${r.name}`);
  }
});
test('the look on a Simulator has an address for every page with a blank in it', () => {
  const said = ['screens.mjs', 'examples.json'].map((f) => readFileSync(fileURLToPath(new URL(`../../scripts/preview/${f}`, import.meta.url).href), 'utf8')).join('\n');
  assert.deepEqual(Object.entries(parity).filter(([p, s]) => p.includes('[') && !s.startsWith('none') && !said.includes(`'${p}':`) && !said.includes(`"${p}":`)).map(([p]) => p), []);
});
test('parity.json has every page of the site', () => {
  const dir = fileURLToPath(new URL('../../../../src/app', import.meta.url).href);
  const pages = (readdirSync(dir, { recursive: true }) as string[]).filter((f) => /(^|\/)page\.tsx$/.test(f)).map((f) => `/${f.split('/').slice(0, -1).filter((x) => !x.startsWith('(')).join('/')}`);
  assert.deepEqual(pages.filter((p) => !(p in parity)).sort(), [], 'add them to parity/<slice>.json, then node scripts/merge-parity.mjs at the top of the repo');
});
test('the address, the query and the app scheme reach the screen', () => {
  assert.deepEqual(routeFor('https://boook.ca/staff/requests?view=open'), { name: 'StaffPage', params: { path: '/staff/requests?view=open' } });
  assert.deepEqual(routeFor('boook://account/stays/BK-10001'), { name: 'Stay', params: { number: 'BK-10001' } });
  assert.deepEqual(routeFor('/account/stays/BK-10001?tipped=1'), { name: 'Stay', params: { number: 'BK-10001', tipped: '1' } });
  assert.deepEqual(routeFor(`/admin/listings/${ID}`), { name: 'AdminPage', params: { page: 'listing', arg: ID } });
  assert.deepEqual(routeFor('/contact'), { name: 'FlowsContact', params: {} });
  assert.deepEqual(routeFor('/api/offers/x/ics?t=1'), { external: 'https://boook.ca/api/offers/x/ics?t=1' });
  assert.deepEqual(routeFor('/unheard-of'), { name: 'Page', params: { path: '/unheard-of' } });
  // the code inside a property (owner/properties/[id]/guide)
  assert.deepEqual(routeFor(`https://boook.ca/account/house/${ID}`), { name: 'Portal', params: { portal: 'guest', screen: 'stays' }, tab: 'guest:stays' });
  assert.deepEqual(routeFor('tel:+14165550100'), { external: 'tel:+14165550100' });
  for (const bad of ['', null, 'javascript:1', '//evil.test']) assert.equal(routeFor(bad), null);
});
test('sign-in links are left to the sign-in screens', () => {
  assert.ok(isSignInLink(`https://boook.ca/account-link/${KEY}`)); assert.ok(isSignInLink('boook://staff-signin?code=x&state=y'));
  assert.ok(!isSignInLink('https://boook.ca/account'));
});

test('Android opens the app for its pages and leaves the server its own addresses', () => {
  const read = (f: string) => JSON.parse(String(readFileSync(fileURLToPath(new URL(`../../${f}`, import.meta.url).href))));
  const data = read('app.json').expo.android.intentFilters[0].data as LinkData[];
  assert.deepEqual(data, androidLinks(Object.keys(parity).filter((p) => !parity[p]!.startsWith('none'))), 'app.json is behind parity.json: node --experimental-strip-types scripts/android-links.mjs');
  const opens = (p: string) => data.some((d) => d.path === p || (d.pathPrefix && p.startsWith(d.pathPrefix)));
  for (const p of ['/', '/book/loft', '/account', '/account-link/abc', '/investor/in/abc', '/staff', '/staff/requests/1', '/admin/seo', '/owner/properties/new', '/unsubscribe']) assert.ok(opens(p), p);
  for (const p of ['/sso/start', '/staff/app-handoff', '/api/m/v1/meta', '/investor/file/x', '/internal/x', '/sitemap.xml', '/go/cars', '/app']) assert.ok(!opens(p), p);
});
