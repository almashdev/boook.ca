// Opens every staff page as every role, follows its links, and lists what a person would run into: a page that refuses
// them, a page that fails, or a button their role may not press. Usage in README.md (node --experimental-strip-types).
import { world } from './lib.mjs';
import { ACTIONS, roleOk } from '../../../../src/server/mobile/staff/actions.ts';

const w = world(process.argv[process.argv.indexOf('--hold') + 1]), found = new Set();
const say = (line) => { if (!found.has(line)) { found.add(line); console.log(line); } };
const SPECIAL = /^(upload:|go:|learn_|lead_call|photo_edit)/; // handled outside the list of writes
let pages = 0, buttons = 0;
for (const role of ['admin', 'sales', 'guest_support', 'operations', 'finance', 'crew']) {
  const headers = { authorization: `Bearer ${w.store(role)['boook.staff.token']}` };
  const get = async (p) => { const r = await fetch(`${w.hold.base}/api/m/v1${p}`, { headers }); return [r.status, await r.json()]; };
  const [, menu] = await get('/staff/menu');
  const queue = [...menu.data.tabs, ...menu.data.more].map((x) => x.path), done = new Set(), seen = {};
  while (queue.length) {
    const p = queue.shift().split('#')[0], shape = p.replace(/[0-9a-f-]{36}/g, '[id]').split('?')[0];
    if (done.has(p) || !p.startsWith('/staff') || (seen[shape] = (seen[shape] ?? 0) + 1) > 4) continue; // four of a kind are enough
    done.add(p); pages++;
    w.sql('delete from app.rate_limit_hits');
    const [status, j] = await get(`/staff/screen?path=${encodeURIComponent(p)}`);
    if (status !== 200) { say(`${role} ${shape}: ${status} ${j.error}`); continue; }
    (function walk(x) {
      if (Array.isArray(x)) return x.forEach(walk);
      if (!x || typeof x !== 'object') return;
      if (typeof x.do === 'string' && x.label) { buttons++; const s = ACTIONS[x.do]; if (!SPECIAL.test(x.do) && !(s && roleOk(s, role))) say(`${role} ${shape}: may not press "${x.label}" (${x.do})`); }
      if (typeof x.go === 'string') queue.push(x.go);
      Object.values(x).forEach(walk);
    })(j.data);
  }
}
console.log(`${pages} pages, ${buttons} buttons, ${found.size} faults`);
process.exit(found.size ? 1 : 0);
