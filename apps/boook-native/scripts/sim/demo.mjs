// The demo stack for the app on a Simulator: a fresh local database of made-up people, a stand-in for the hub and the real
// site (the smoke test, held once it is seeded), and one address in front of them for the app. Nothing here knows the live site.
//   node --experimental-strip-types scripts/sim/demo.mjs        (needs Postgres, and the site's build: npm run build)
// The address answers /api as the site does, and tells the look (look.mjs) and the entry of the app (index.tsx):
//   /__people        every screen of each person        /__person?who=  who signs in next    /__signed-in  the app did so
//   /__signal?off=1  the phone has no signal: every other request breaks off     /__photos  how many photos the owner's place has
//   /__quiet         waits until the app asks nothing more, then says what failed since the last time
import { spawn } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fill, PEOPLE, world } from '../preview/lib.mjs';
import { missing, screensOf } from '../preview/screens.mjs';
import { serve } from '../preview/server.mjs';

const PORT = 3271, root = fileURLToPath(new URL('../../../../', import.meta.url)), hold = path.join(tmpdir(), 'boook-sim-hold.json');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
rmSync(hold, { force: true });
const site = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', 'tests/smoke/run.ts'], { cwd: root, detached: true, stdio: ['ignore', 'inherit', 'inherit'], env: { SMOKE_PORT: '3261', SMOKE_DB: 'boook_sim', ...process.env, SMOKE_HOLD: hold } });
site.on('exit', (code) => { console.error(`the site ended (${code})`); process.exit(1); });
/** Ends the smoke run and the site it started: they are one group of processes. */
const stop = (code) => { site.removeAllListeners('exit'); try { process.kill(-site.pid); } catch { /* gone */ } process.exit(code); };
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => stop(0));
while (!existsSync(hold)) await sleep(500);
await sleep(500); // the file is there and whole

const w = world(hold);
fill(w);
const people = {}; let gaps = 0;
for (const who of PEOPLE) {
  const store = w.store(who), list = screensOf(w, who, store);
  let menu = [];
  if (store['boook.staff.token']) { const { data } = await (await fetch(`${w.hold.base}/api/m/v1/staff/menu`, { headers: { authorization: `Bearer ${store['boook.staff.token']}` } })).json(); menu = [...data.tabs, ...data.more].map((x) => x.path); }
  const left = [...missing(who, list, menu), ...list.filter((x) => !x.url).map((x) => x.route)];
  if (left.length) { console.error(`${who}: no address for ${left.join(' ')}`); gaps++; }
  people[who] = { store, list: list.filter((x) => x.url) };
}
if (gaps) stop(1);

let person = 'visitor', signedIn = false, busy = 0, last = Date.now(), bad = [], off = false;
const short = (u) => decodeURIComponent(`${u.pathname}${u.searchParams.has('path') ? ` ${u.searchParams.get('path')}` : ''}`).replace(/[0-9a-f]{8}-[0-9a-f-]{27}|[0-9a-f]{32,}/g, '[id]');
await serve({ target: w.hold.base, port: PORT, own(req, res, u) {
  const say = (x, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(x)); return true; };
  if (u.pathname === '/__people') return say(Object.fromEntries(Object.entries(people).map(([who, p]) => [who, p.list])));
  if (u.pathname === '/__person') { const who = u.searchParams.get('who'); if (who && !people[who]) return say({}, 404); if (who) { person = who; signedIn = false; bad = []; } return say({ store: people[person].store }); }
  if (u.pathname === '/__signed-in') { signedIn = true; return say({}); }
  if (u.pathname === '/__signal') { off = u.searchParams.has('off'); return say({}); }
  if (u.pathname === '/__photos') return say({ photos: Number(w.sql(`select count(*) from app.listing_photo where listing_id = '${w.id.property}'`)) });
  if (u.pathname === '/__quiet') {
    (async () => { for (let i = 0; i < 100 && (busy || Date.now() - last < 700); i++) await sleep(200); w.sql('delete from app.rate_limit_hits'); const now = busy ? [...bad, 'still loading after 20 s'] : bad; bad = []; say({ signedIn, bad: now }); })();
    return true;
  }
  if (off) { req.socket.destroy(); return true; }
  // the street tiles are only on the live server: no file here, so the map draws its own outlines
  if (u.pathname === '/live-map/tiles/status.json') return say({});
  // an error in the app itself (kit native-app/problem) is kept here
  if (u.pathname === '/api/track') { let raw = ''; req.on('data', (d) => { raw += d; }).on('end', () => { let m = 'unknown'; try { m = JSON.parse(raw).message; } catch { /* said as unknown */ } bad.push(`error in the app: ${String(m).slice(0, 200)}`); say({}); }); return true; }
  busy++;
  res.on('close', () => { busy--; last = Date.now(); if (res.statusCode >= 400) bad.push(`${res.statusCode} ${req.method} ${short(u)}`); });
  return false;
} });
console.log(`demo stack ready on http://127.0.0.1:${PORT}: ${Object.entries(people).map(([who, p]) => `${who} ${p.list.length}`).join(', ')} screens`);
