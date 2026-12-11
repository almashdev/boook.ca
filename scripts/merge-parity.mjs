// REQ-094: apps/boook-native/parity/<slice>.json (one per slice) merge into parity.json, sorted. Run: node scripts/merge-parity.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const dir = 'apps/boook-native/parity';
const all = {};
for (const f of readdirSync(dir).filter((n) => n.endsWith('.json')).sort()) {
  for (const [k, v] of Object.entries(JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')))) {
    if (k in all && all[k] !== v) { console.error(`parity: ${k} is in two slices (${all[k]} and ${v})`); process.exit(1); }
    all[k] = v;
  }
}
writeFileSync('apps/boook-native/parity.json', JSON.stringify(Object.fromEntries(Object.entries(all).sort()), null, 2) + '\n');
console.log(`parity.json: ${Object.keys(all).length} routes`);
