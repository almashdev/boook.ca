#!/usr/bin/env node
// Opens every screen of every role in the real app on one Simulator and keeps a picture of each. Called by
// .github/workflows/simulator-look.yml with the demo stack (demo.mjs) already up on this Mac:
//   node look.mjs --kind duo|iphone|ipad --app <App.app> --demo http://127.0.0.1:3271 --out <folder> [--only guest,admin]
// The iPhone Duo is walked folded and open, and folded and turned with a screen up; duoctl (DUOCTL) does that, Apple's simctl
// cannot. Dark mode: the tabs of every role, a form, a list and a public page (DARK below). The run fails when the app stopped, threw an error, was refused an answer by the
// demo site, did not sign the person in, a fold was refused or a picture is missing. The log names screens, never what is on them.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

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
/** A picture once the app asks the demo site nothing more, with what went wrong on the way. */
async function picture(name) {
  const { signedIn, bad } = await (await fetch(`${demo}/__quiet`)).json();
  if (!signedIn) fault(`${name}: the app has not signed the demo person in`);
  for (const b of new Set(bad)) fault(`${name}: ${b}`);
  await sleep(600); // the screen slides in
  try {
    const file = join(out, `${name}.png`);
    if (kind === 'duo') duo('screenshot', file); else sim('io', id, 'screenshot', file);
    pictures.push(name);
  } catch (e) { fault(`no picture of ${name}: ${why(e)}`); }
  if (!running()) { fault(`the app was not running at ${name}`); launch(); await sleep(8000); }
}
const people = await (await fetch(`${demo}/__people`)).json();
const unknown = only.filter((w) => !people[w]); if (unknown.length) { console.error(`no such role: ${unknown.join(', ')}. Roles: ${Object.keys(people).join(', ')}`); process.exit(2); }
sim('boot', id); sh('xcrun', ['simctl', 'bootstatus', id, '-b'], { timeout: 900_000 });
for (let i = 0; i < 40 && Number(sh('sysctl', ['-n', 'vm.loadavg']).match(/[\d.]+/)[0]) > 20; i++) await sleep(15_000); // a first start keeps a small Mac busy
sim('install', id, app);
// without this the first link shows "Open in BOOOK?" over every picture
spawnSync('xcrun', ['simctl', 'spawn', id, 'defaults', 'write', 'com.apple.launchservices.schemeapproval', `com.apple.CoreSimulator.CoreSimulatorBridge-->${SCHEME}`, BUNDLE]);
sim('status_bar', id, 'override', '--time', '9:41', '--batteryState', 'charged', '--batteryLevel', '100');

/** Signs one made-up person in, then opens the first tab and each of the screens given. */
async function tour(who, shape, screens = people[who]) {
  await fetch(`${demo}/__person?who=${who}`);
  launch(); await sleep(6000); await picture(`${who}-${shape}-tab_first`);
  for (const { route, url } of screens) { sim('openurl', id, `${SCHEME}://${url.slice(1)}`); await sleep(900); await picture(`${who}-${shape}-${route.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'home'}`); }
}
/** Dark mode beyond the tabs: a form and a list of each role (a partner and an investor have one page of their own each). */
const DARK = {
  visitor: ['/contact', '/book'], guest: ['/account/profile', '/account/listings'], owner: ['/owner/profile', '/owner/statements'], partner: ['/partners/portal/[id]/[key]'], investor: ['/investor/documents'],
  sales: ['/staff/requests/new', '/staff/leads'], guest_support: ['/staff/issues/[id]', '/staff/issues'], operations: ['/staff/turnovers/[id]', '/staff/turnovers'], finance: ['/staff/expenses', '/staff/payouts'], crew: ['/staff/turnovers/[id]', '/staff/turnovers'], admin: ['/admin/settings', '/staff/requests']
};
const dark = (w) => [...people[w].filter((s) => s.route.startsWith('tab ')), ...(DARK[w] ?? []).flatMap((route) => { const s = people[w].find((x) => x.route === route); if (!s) fault(`dark: ${w} has no screen ${route}`); return s ? [s] : []; }), { route: '/about', url: '/about' }];
const who = Object.keys(people).filter((w) => !only.length || only.includes(w));
const step = async (name, run) => { try { await run(); } catch (e) { fault(`${name}: ${why(e)}`); } };
for (const w of who) {
  if (kind !== 'duo') { await step(w, () => tour(w, 'tall')); continue; }
  await step(`${w} folded`, async () => { duo('close'); await sleep(2000); await tour(w, 'folded'); });
  await step(`${w} opened with the last screen up`, async () => { duo('open', '--duration', 1); await sleep(2500); await picture(`${w}-opened-same_screen`); });
  await step(`${w} open`, async () => { duo('rotate', 'landscape'); await sleep(1500); await tour(w, 'open'); duo('rotate', 'portrait'); await sleep(2000); await picture(`${w}-turned-same_screen`); });
}
await step('dark', async () => { sim('ui', id, 'appearance', 'dark'); for (const w of who) await tour(w, 'dark', dark(w)); });
writeFileSync(join(out, 'result.json'), JSON.stringify({ kind, pictures, faults }, null, 1));
console.log(`${pictures.length} pictures, ${faults.length} faults`); process.exit(faults.length ? 1 : 0);
