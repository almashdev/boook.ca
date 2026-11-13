// Loads the neighbourhoods and points of interest (db/places/*.json) into the database. Cities are the kit's official
// Ontario municipality list (migration 0022); a row here whose city is not on that list is skipped. Coordinates in the
// file are approximate until a row is marked "verified": true, and only verified rows show a distance on a page. Safe to run again: rows are replaced by id. The deploy runs it after the migrations.
//   DATABASE_URL=... node scripts/places/load.mjs
// ported from carmacars web/scripts/places/load.mjs. A gazetteer row never makes a page by itself: place pages still
// need real properties and pass the quality gate.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'db', 'places');
const rows = readdirSync(dir).filter((f) => f.endsWith('.json')).sort().flatMap((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')));
const bad = rows.filter((r) => !/^[a-z][a-z0-9-]{1,79}$/.test(r.id) || !['area', 'poi'].includes(r.kind) || typeof r.lat !== 'number' || typeof r.lng !== 'number' || !r.name || !r.city_id);
if (bad.length) { console.error(`places: ${bad.length} bad rows, first: ${JSON.stringify(bad[0])}`); process.exit(1); }
if (process.argv.includes('--check')) { console.log(`places ok: ${rows.length} rows`); process.exit(0); }
if (!process.env.DATABASE_URL) { console.error('DATABASE_URL is needed'); process.exit(1); }
const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
try { const [r] = await sql`select app.gazetteer_load(${JSON.stringify(rows)}::text::jsonb) as r`; console.log('places loaded:', JSON.stringify(r.r)); } finally { await sql.end(); }
