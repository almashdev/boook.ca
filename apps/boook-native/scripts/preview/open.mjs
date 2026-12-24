// Prints an address that opens the app in a browser, signed in as one kind of person. Usage in README.md.
import { build } from './build.mjs';
import { serve } from './server.mjs';
import { PEOPLE, world } from './lib.mjs';
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const who = arg('who', 'visitor'), w = world(arg('hold')), bundle = '/tmp/boook-preview/app.js';
if (!PEOPLE.includes(who)) throw new Error(`--who is one of ${PEOPLE.join(', ')}`);
await build(bundle);
const site = await serve({ bundle, target: w.hold.base, port: Number(arg('port', 3990)) });
console.log(`${site.base}/__preview?os=${arg('os', 'ios')}&seed=${encodeURIComponent(JSON.stringify(w.store(who)))}`);
