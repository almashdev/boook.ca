#!/usr/bin/env node
// Opens every screen of every role in the real app on one Simulator and keeps a picture of each. Called by
// .github/workflows/simulator-look.yml with the demo stack (demo.mjs) already up on this Mac:
//   node look.mjs --kind duo|iphone|ipad --app <App.app> --demo http://127.0.0.1:3271 --out <folder> [--only guest,admin] [--hands|--film]
// --hands takes the short look in its place: one real photo upload, typing in the lowest field of a long form and in a chat, a signature,
// opened pages with a list, and pages opened again with no signal, light and dark (hands/Hands.swift is the finger).
// --film makes one film per role in place of pictures (film-<role>.mp4): the finger scrolls each page of FILM below.
// The iPhone Duo is walked folded and open, and folded and turned with a screen up; duoctl (DUOCTL) does that, Apple's simctl
// cannot. Dark mode: the tabs of every role, a form, a list and a public page (DARK below). The run fails when the app stopped, threw an error, was refused an answer by the
// demo site, did not sign the person in, a fold was refused or a picture is missing. The log names screens, never what is on them.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const [kind, app, demo, out] = ['kind', 'app', 'demo', 'out'].map((n) => arg(n)); const only = arg('only', '').split(',').filter(Boolean);
if (!kind || !app || !demo || !out) { console.error('usage: see the top of this file'); process.exit(2); }
mkdirSync(out, { recursive: true });
const BUNDLE = 'ca.boook.app', SCHEME = 'boook';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sh = (cmd, args, o = {}) => execFileSync(cmd, args, { encoding: 'utf8', timeout: 180_000, stdio: ['ignore', 'pipe', 'pipe'], ...o });
const sim = (...a) => sh('xcrun', ['simctl', ...a]);
const faults = [], pictures = [];
const fault = (m) => { faults.push(m); console.log(`::error::${kind}: ${m}`); };
const why = (e) => String(e.stderr || e.message).trim().slice(0, 300);

/** The newest Simulator of this kind on the Mac, made when there is none. */
function device() {
  const want = { duo: /iPhone-Duo$/, iphone: /iPhone-\d+$/, ipad: /iPad-Pro-13-inch/ }[kind];
  const newest = (a, b) => b.localeCompare(a, 'en', { numeric: true });
  const found = Object.entries(JSON.parse(sim('list', 'devices', 'available', '-j')).devices).flatMap(([rt, ds]) => ds.map((d) => ({ ...d, rt }))).filter((d) => want.test(d.deviceTypeIdentifier)).sort((a, b) => newest(a.rt, b.rt) || newest(a.deviceTypeIdentifier, b.deviceTypeIdentifier))[0];
  if (found) return found.udid;
  const rt = JSON.parse(sim('list', 'runtimes', '-j')).runtimes.filter((r) => r.isAvailable && r.platform === 'iOS').sort((a, b) => newest(a.version, b.version))[0];
  const type = JSON.parse(sim('list', 'devicetypes', '-j')).devicetypes.map((t) => t.identifier).filter((t) => want.test(t)).sort(newest)[0];
  if (!rt || !type) throw new Error(`this Mac has no ${kind} Simulator (the iPhone Duo needs the runner xcode-27)`);
  return sim('create', `look-${kind}`, type, rt.identifier).trim();
}
const id = device(), duo = (...a) => sh('python3', [process.env.DUOCTL, '-d', id, ...a.map(String)]);
const running = () => (spawnSync('xcrun', ['simctl', 'spawn', id, 'launchctl', 'list'], { encoding: 'utf8', timeout: 60_000 }).stdout ?? '').includes(BUNDLE);
const launch = () => sim('launch', '--terminate-running-process', id, BUNDLE);
/** Asks the demo stack. A test of some minutes holds this script, so the connection from before it may be gone: then once more. */
const ask = async (path) => { for (let i = 0; ; i++) { try { return await (await fetch(`${demo}/${path}`)).json(); } catch (e) { if (i === 3) throw e; await sleep(1000); } } };
/** Waits until the app asks the demo site nothing more, and names what went wrong since the last time. */
async function quiet(name) {
  let { signedIn, bad } = await ask('__quiet');
  for (let i = 0; i < 20 && !signedIn; i++) { await sleep(2000); const next = await ask('__quiet'); signedIn = next.signedIn; bad = [...bad, ...next.bad]; } // a busy Mac starts the app late
  if (!signedIn) fault(`${name}: the app has not signed the demo person in`);
  for (const b of new Set(bad)) fault(`${name}: ${b}`);
}
/** A picture once the app asks the demo site nothing more, with what went wrong on the way. */
async function picture(name) {
  await quiet(name);
  await sleep(600); // the screen slides in
  try {
    const file = join(out, `${name}.png`);
    if (kind === 'duo') duo('screenshot', file); else sim('io', id, 'screenshot', file);
    pictures.push(name);
  } catch (e) { fault(`no picture of ${name}: ${why(e)}`); }
  if (!running()) { fault(`the app was not running at ${name}`); launch(); await sleep(8000); }
}
const people = await ask('__people');
const unknown = only.filter((w) => !people[w]); if (unknown.length) { console.error(`no such role: ${unknown.join(', ')}. Roles: ${Object.keys(people).join(', ')}`); process.exit(2); }
sim('boot', id); sh('xcrun', ['simctl', 'bootstatus', id, '-b'], { timeout: 900_000 });
for (let i = 0; i < 40 && Number(sh('sysctl', ['-n', 'vm.loadavg']).match(/[\d.]+/)[0]) > 20; i++) await sleep(15_000); // a first start keeps a small Mac busy
sim('install', id, app);
// without this the first link shows "Open in BOOOK?" over every picture
spawnSync('xcrun', ['simctl', 'spawn', id, 'defaults', 'write', 'com.apple.launchservices.schemeapproval', `com.apple.CoreSimulator.CoreSimulatorBridge-->${SCHEME}`, BUNDLE]);
sim('status_bar', id, 'override', '--time', '9:41', '--batteryState', 'charged', '--batteryLevel', '100');

/** Signs one made-up person in, then opens the first tab and each of the screens given. */
async function tour(who, shape, screens = people[who]) {
  await ask(`__person?who=${who}`);
  launch(); await sleep(6000); await picture(`${who}-${shape}-tab_first`);
  for (const { route, url } of screens) { sim('openurl', id, `${SCHEME}://${url.slice(1)}`); await sleep(900); await picture(`${who}-${shape}-${route.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'home'}`); }
}
/** Dark mode beyond the tabs: a form and a list of each role (a partner and an investor have one page of their own each). */
const DARK = {
  visitor: ['/contact', '/book'], guest: ['/account/profile', '/account/listings'], owner: ['/owner/profile', '/owner/statements'], partner: ['/partners/portal/[id]/[key]'], investor: ['/investor/documents'],
  sales: ['/staff/requests/new', '/staff/leads'], guest_support: ['/staff/issues/[id]', '/staff/issues'], operations: ['/staff/turnovers/[id]', '/staff/turnovers'], finance: ['/staff/expenses', '/staff/payouts'], crew: ['/staff/turnovers/[id]', '/staff/turnovers'], admin: ['/admin/settings', '/staff/requests']
};
const dark = (w) => [...people[w].filter((s) => s.route.startsWith('tab ')), ...(DARK[w] ?? []).flatMap((route) => { const s = people[w].find((x) => x.route === route); if (!s) fault(`dark: ${w} has no screen ${route}`); return s ? [s] : []; }), { route: '/about', url: '/about' }];
/** Pages with two cards side by side on the open Duo, one under the other folded: the Duo is opened while they are up. */
const PAIRS = { visitor: ['/book'], guest: ['/account/listings'], owner: ['/owner/statements'], admin: ['/admin/seo', '/admin/health'] };
const who = Object.keys(people).filter((w) => !only.length || only.includes(w));
const step = async (name, run) => { try { await run(); } catch (e) { fault(`${name}: ${why(e)}`); } };

const NEVER = 'This page did not open|This did not load|No connection|You are offline';
/** One test of hands/Hands.swift on the screen that is open. Its own words name the fault. */
function hands(test, name, more = {}) {
  const env = { ...process.env, TEST_RUNNER_OUT: resolve(out), TEST_RUNNER_NAME: name, ...Object.fromEntries(Object.entries(more).map(([k, v]) => [`TEST_RUNNER_${k}`, v])) };
  const r = spawnSync('xcodebuild', ['test-without-building', '-project', 'Hands.xcodeproj', '-scheme', 'Hands', '-destination', `id=${id}`, '-derivedDataPath', 'build', `-only-testing:Hands/Hands/${test}`], { cwd: HANDS, env, encoding: 'utf8', timeout: 600_000, maxBuffer: 1e8 });
  const said = `${r.stdout ?? ''}`; for (const l of said.matchAll(/^SEEN .*/gm)) console.log(`${name}: ${l[0]}`);
  pictures.push(name);
  if (r.status !== 0) fault(`${name}: ${[...said.matchAll(/error: .*? : (.*)/g)].map((m) => m[1].replace(/^.*? - /, '')).join('; ').slice(0, 300) || `the test ended with ${r.status}`}`);
}
const HANDS = fileURLToPath(new URL('./hands/', import.meta.url));
const to = async (w, route) => { const s = people[w].find((x) => x.route === route); if (!s) throw new Error(`${w} has no screen ${route}`); sim('openurl', id, `${SCHEME}://${s.url.slice(1)}`); await sleep(2500); await quiet(route); await sleep(800); };
const as = async (w) => { await ask(`__person?who=${w}`); launch(); await sleep(7000); await quiet(`${w} signs in`); };
const photos = async () => (await ask('__photos')).photos;
async function look(shape, first) {
  const at = (n) => `${n}-${shape}`;
  await as('owner');
  if (first) await step('upload', async () => {
    await to('owner', '/owner/properties/[id]'); const before = await photos(); hands('testPhoto', at('upload'));
    for (let i = 0; i < 20 && (await photos()) === before; i++) await sleep(2000);
    if ((await photos()) !== before + 1) fault(`upload: the site has ${(await photos()) - before} new photos, not 1`);
    await picture(at('upload-stored'));
  });
  for (const [w, route, word] of [['owner', '/owner/statements', 'statement'], ['sales', '/staff/leads', 'lead'], ['visitor', '/book', 'place']]) await step(route, async () => { if (w !== 'owner') await as(w); await to(w, route); hands('testWords', at(`list${route.replace(/\W+/g, '_')}`), { WANT: word, NEVER }); });
  await step('long form', async () => { await to('visitor', '/list-your-property'); hands('testType', at('typing-form'), { LABEL: 'Tell us about the property' }); });
  await step('partner form', async () => { await to('visitor', '/partners'); hands('testType', at('typing-partner'), { LABEL: 'Who you would refer' }); });
  // folded and opened twice while somebody types: the app stays open and keeps the words
  if (kind === 'duo') await step('typed and folded', async () => {
    for (let i = 1; i <= 2; i++) { duo('close'); await sleep(2500); if (i === 1) await picture(at('typed-folded')); duo('open', '--duration', 1); await sleep(2500); if (!running()) throw new Error(`the app closed when the phone was opened the ${i === 1 ? 'first' : 'second'} time`); }
    hands('testKept', at('typed-opened'), { LABEL: 'Who you would refer' });
  });
  await step('visitor chat', async () => { await to('visitor', '/book'); hands('testType', at('typing-visitor-chat'), { LABEL: 'Your message', PRESS: 'Chat' }); });
  await step('chat', async () => { await as('sales'); await to('sales', '/staff/inbox/[id]'); hands('testType', at('typing-chat'), { LABEL: 'Your reply (sign with your own name only)' }); });
  await step('visitor map', async () => { await to('sales', '/staff/visitors'); await sleep(15_000); await picture(at('visitors-map')); });
  await step('sheet', async () => { await as('operations'); await to('operations', '/staff/maintenance'); hands('testType', at('typing-sheet'), { LABEL: 'What was done', PRESS: 'Mark done' }); });
  await step('signature', async () => { await as('owner'); await to('owner', '/owner/agreements/[token]'); hands('testSign', at('signature')); });
  await step('no signal', async () => {
    await as('guest'); const pages = [['visitor', '/book/[slug]'], ['guest', '/account/stays/[number]']];
    for (const [w, r] of pages) await to(w, r);
    await ask(`__signal?off=1`); launch(); await sleep(8000); // a fresh start: what shows comes from the phone, not from the open app
    try { for (const [w, r] of pages) { sim('openurl', id, `${SCHEME}://${people[w].find((x) => x.route === r).url.slice(1)}`); await sleep(4000); hands('testWords', at(`no_signal${r.replace(/\W+/g, '_')}`), { WANT: 'Weak or no signal', NEVER }); }
      // the line's colour keeps clear of the clock at the side of a wide open Duo, and of the top of a folded one
      if (kind === 'duo') { duo('rotate', 'landscape'); await sleep(2000); await picture(at('no_signal-wide')); duo('rotate', 'portrait'); duo('close'); await sleep(2500); await picture(at('no_signal-folded')); duo('open', '--duration', 1); await sleep(2500); } }
    finally { await ask(`__signal`); }
  });
}
/** What each role's film shows after its tabs: the work of that person, in the order it is done. */
const FILM = {
  visitor: ['/', '/book', '/book/[slug]', '/cars/[slug]', '/boats', '/chauffeur', '/stays', '/compare', '/how-it-works', '/list-your-property', '/partners'],
  guest: ['/my-request/[token]', '/offer/[token]', '/account/stays/[number]', '/account/stays/[number]/guide', '/account/rewards', '/account/listings', '/account/profile'],
  owner: ['/owner/properties/[id]', '/owner/stays', '/owner/statements/[id]', '/owner/performance', '/owner/documents', '/owner/agreements/[token]'],
  partner: ['/partners/portal/[id]/[key]'], investor: ['/investor', '/investor/documents', '/investor/updates'],
  sales: ['/staff/now', '/staff/leads/[id]', '/staff/requests/[id]', '/staff/requests/new', '/staff/inbox/[id]', '/staff/visitors', '/staff/calendar', '/staff/owners/[id]', '/staff/tasks'],
  guest_support: ['/staff/now', '/staff/requests/[id]', '/staff/inbox/[id]', '/staff/issues/[id]', '/staff/checkins/[id]', '/staff/deposits', '/staff/reviews', '/staff/tasks'],
  operations: ['/staff/now', '/staff/turnovers/[id]', '/staff/checkins/[id]', '/staff/crew-plan', '/staff/maintenance', '/staff/supplies', '/staff/issues/[id]', '/staff/tasks'],
  finance: ['/staff/now', '/staff/money', '/staff/statements/[id]', '/staff/payouts', '/staff/deposits', '/staff/expenses', '/staff/accounting', '/staff/payroll'],
  crew: ['/staff/turnovers', '/staff/turnovers/[id]', '/staff/checkins/[id]', '/staff/crew-plan', '/staff/supplies', '/staff/pay'],
  admin: ['/staff/now', '/admin', '/admin/kpis', '/admin/listings/[id]', '/staff/visitors', '/staff/calendar', '/staff/approvals', '/admin/staff', '/admin/agents', '/admin/health', '/admin/settings', '/staff/tasks']
};
/** One film: the finger says when it is ready for the next page, this script opens it. Both use files in the folder. */
async function film(w) {
  await as(w);
  const urls = [...people[w].filter((s) => s.route.startsWith('tab ')), ...FILM[w].flatMap((route) => { const s = people[w].find((x) => x.route === route); if (!s) fault(`film: ${w} has no screen ${route}`); return s ? [s] : []; })].map((s) => s.url);
  const mark = (n) => join(resolve(out), `next-${n}`), file = join(out, `film-${w}.mp4`);
  for (let n = 0; n <= urls.length; n++) { rmSync(mark(n), { force: true }); rmSync(`${mark(n)}-open`, { force: true }); }
  const finger = spawn('xcodebuild', ['test-without-building', '-project', 'Hands.xcodeproj', '-scheme', 'Hands', '-destination', `id=${id}`, '-derivedDataPath', 'build', '-only-testing:Hands/Hands/testFilm'], { cwd: HANDS, stdio: 'ignore', env: { ...process.env, TEST_RUNNER_OUT: resolve(out), TEST_RUNNER_PAGES: String(urls.length) } });
  const done = new Promise((r) => finger.on('exit', r));
  let camera, filmed;
  try {
    for (let n = 0; n <= urls.length; n++) {
      for (let i = 0; i < (n ? 240 : 900) && !existsSync(mark(n)); i++) { if (finger.exitCode !== null) break; await sleep(250); }
      if (!existsSync(mark(n))) throw new Error(`the finger stopped before page ${n + 1} of ${urls.length}`);
      if (n === urls.length) break;
      if (!n) { camera = spawn('xcrun', ['simctl', 'io', id, 'recordVideo', '--codec', 'h264', '--force', file], { stdio: 'ignore' }); filmed = new Promise((r) => camera.on('exit', r)); await sleep(3000); }
      sim('openurl', id, `${SCHEME}://${urls[n].slice(1)}`); await quiet(`film ${w} ${n + 1}`);
      if (!running()) throw new Error(`the app closed at page ${n + 1}`);
      writeFileSync(`${mark(n)}-open`, '');
    }
  } finally {
    camera?.kill('SIGINT'); await filmed; if (finger.exitCode === null) finger.kill(); await done;
    for (let n = 0; n <= urls.length; n++) { rmSync(mark(n), { force: true }); rmSync(`${mark(n)}-open`, { force: true }); }
  }
  if (!existsSync(file) || statSync(file).size < 200_000) throw new Error('the film is empty');
  pictures.push(`film-${w}`);
}
if (process.argv.includes('--hands') || process.argv.includes('--film')) {
  sh('xcodegen', ['-q'], { cwd: HANDS });
  sh('xcodebuild', ['build-for-testing', '-project', 'Hands.xcodeproj', '-scheme', 'Hands', '-destination', `id=${id}`, '-derivedDataPath', 'build', 'CODE_SIGN_IDENTITY=-'], { cwd: HANDS, timeout: 1_200_000, maxBuffer: 1e8 });
}
if (process.argv.includes('--film')) {
  for (const w of who) await step(`film ${w}`, () => film(w));
} else if (process.argv.includes('--hands')) {
  // a new iPhone Duo builds its photo library first: the first try can stand for minutes
  for (let i = 1; ; i++) { try { sh('xcrun', ['simctl', 'addmedia', id, fileURLToPath(new URL('./widget-photo.jpg', import.meta.url))], { timeout: 420_000 }); break; } catch (e) { if (i === 3) { fault(`the photo could not be added: ${why(e)}`); break; } await sleep(20_000); } }
  if (kind === 'duo') { duo('open', '--duration', 1); await sleep(2500); duo('rotate', 'landscape'); await sleep(2000); } // upright, a finger does not move the page
  await look('light', true); sim('ui', id, 'appearance', 'dark'); await sleep(1500); await look('dark', false);
} else {
  for (const w of who) {
    if (kind !== 'duo') { await step(w, () => tour(w, 'tall')); continue; }
    await step(`${w} folded`, async () => { duo('close'); await sleep(2000); await tour(w, 'folded'); });
    await step(`${w} opened with the last screen up`, async () => { duo('open', '--duration', 1); await sleep(2500); await picture(`${w}-opened-same_screen`); });
    for (const route of PAIRS[w] ?? []) await step(`${w} opened on ${route}`, async () => { duo('close'); await sleep(2000); await to(w, route); duo('open', '--duration', 1); await sleep(2500); await picture(`${w}-opened-on${route.replace(/\W+/g, '_')}`); });
    await step(`${w} open`, async () => { duo('rotate', 'landscape'); await sleep(1500); await tour(w, 'open'); duo('rotate', 'portrait'); await sleep(2000); await picture(`${w}-turned-same_screen`); });
  }
  await step('dark', async () => { sim('ui', id, 'appearance', 'dark'); for (const w of who) await tour(w, 'dark', dark(w)); });
}
writeFileSync(join(out, 'result.json'), JSON.stringify({ kind, pictures, faults }, null, 1));
console.log(`${pictures.length} pictures, ${faults.length} faults`); process.exit(faults.length ? 1 : 0);
