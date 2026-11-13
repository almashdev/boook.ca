// Turns the existing site's sample listings (data/listings.json at the import commit) into a migration.
// Run once: node scripts/gen-sample-listings.mjs <listings.json> > db/migrations/0015_sample_listings.sql
import { readFileSync } from 'node:fs';
const rows = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const seen = new Set();
const slug = (t) => { let s = t.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); while (seen.has(s)) s += '-2'; seen.add(s); return s; };
const out = ['-- The 56 sample listings of the existing site, kept as sample items only: flagged, labelled on the page, out of the',
  '-- sitemap and the place pages, and a request on one makes a lead, never a stay. Photos are stock images.',
  'insert into app.listing (slug, category, title, location_label, market, description, price_cents, price_unit, max_guests, images, available, featured, is_sample) values'];
out.push(rows.map((l) => `  (${q(slug(l.title))}, ${q(l.category)}, ${q(l.title)}, ${q(l.location)}, ${q(l.city)}, ${q(l.description)}, ${l.price * 100}, ${q(l.priceUnit)}, ${l.maxGuests}, ${q(JSON.stringify(l.images))}::jsonb, ${l.available}, ${l.featured}, true)`).join(',\n') + ';');
out.push('', 'update app.schema_marker set version = 15, applied_at = now();');
console.log(out.join('\n'));
