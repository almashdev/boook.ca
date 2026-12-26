// The SEO grid (REQ-071). A page address is
//   /<family>/<item>[/<item>...][/for/<use case>][/in/<place>]      one item per dimension, in the family's order
//   /compare/<group>/<a>-vs-<b>[/for/<use case>][/in/<place>]       two items of one group
//   /compare/areas/<place>/vs/<place>                               a place and one of its nearest places
//   /for/<use case>[/in/<place>]    /in/<place>
// and an item may be written with one of its synonyms. Nothing is stored: a page is built from the dimension tables, the
// place set and the brand's own facts when it is asked for, so the number of addresses is arithmetic.
//
// Real data only: a sentence comes from an item's own facts, the place's own facts (position, population, neighbours) or
// the brand's service line. A place the brand does not serve says "coming soon". Indexing (the long-tail gate, as
// an earlier indexing drop) is one function, `indexable`, that both the page and the sitemap ask. A place we serve or that has
// facts of its own (population and neighbours) is indexed; Canada, a province and a place without them only with one choice.
// Every other address is served at once with `noindex, follow` and linked from its neighbours.
import { placeBySlug, placeIndex, placeLabel, creditFor, type Place } from './places.ts';

export interface Item { slug: string; name: string; /** how it reads inside a phrase */ text: string; blurb: string; facts: Array<[string, string]>; tips: string[]; aliases?: string[] }
export interface Dim { id: string; label: string; items: Item[] }
export interface UseCase { slug: string; name: string; audience: string; blurb: string; tips: string[] }
export interface Family { slug: string; name: string; dims: Dim[]; /** "2-bedroom condos with parking for monthly stays" */ phrase(sel: Item[]): string; valid?(sel: Item[]): boolean; /** only these places have pages for this family (others answer 404) */ scope?: (p: Place) => boolean; /** no occasion pages for this family */ noOccasions?: boolean; /** more groups of links: the other side of the business, a guide with the rules */ related?: Array<{ title: string; links: Array<{ href: string; label: string }> }>; cta: { label: string; href: string } }
export interface CompareGroup { slug: string; name: string; items: Item[]; /** "monthly rental" read in "<a> vs <b>" */ subject: string }
export interface Serve { served: boolean; line: string }
export interface Brand { name: string; families: Family[]; useCases: UseCase[]; compare: CompareGroup[]; serve(p: Place): Serve; about: string; cta: { label: string; href: string } }

export interface Section { h: string; p?: string[]; ul?: string[] }
export interface GridPage {
  path: string; canonical: string; title: string; description: string; h1: string; lead: string; trail: Array<[string, string?]>;
  sections: Section[]; table?: { caption: string; head: string[]; rows: string[][] }; faqs: Array<{ question: string; answer: string }>;
  links: Array<{ title: string; links: Array<{ href: string; label: string }> }>; cta: { label: string; href: string }; facts: number; credit: string | null;
}
export interface Resolved { page: GridPage; index: boolean }

export const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
export const list = (xs: string[]): string => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
export const slugify = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
/** Cut at a word, never in the middle of one. */
export const clip = (s: string, n: number): string => {
  if (s.length <= n) return s;
  const c = s.slice(0, n); const sentence = c.lastIndexOf('. ');
  if (sentence > n * 0.55) return c.slice(0, sentence + 1);
  const i = c.slice(0, -1).lastIndexOf(' '); const cut = (i > n / 2 ? c.slice(0, i) : c.slice(0, -1)).replace(/[,;:.\s]+$/, '');
  return `${cut.replace(/(?:\s+(?:for|with|in|and|that|the|a|an|to|of|or|by|per|on|at|from|under|up))+$/i, '')}.`;
};
const PER: Record<string, string> = { hour: 'Hourly', day: 'Daily', week: 'Weekly', month: 'Monthly' };
/** The same words shorter, before any are cut: "X rentals by the month" reads "Monthly X rentals", so a title never loses the choice it is about. */
const shorter = (s: string): string => {
  const t = s.replace(/ with a chauffeur(?= in an? )/, '').replace(/^Chauffeur service for (?:an? )?(.+?)(?= in an? )/, (_, x: string) => cap(x));
  const m = /^(.*?) by the (hour|day|week|month)\b(.*)$/.exec(t); return m ? `${PER[m[2]!]} ${m[1]}${m[3]}` : t;
};
/** The first words of a long place name, cut at a space or a dash, never inside a word. */
const shortPlace = (name: string, n: number): string => { if (name.length <= n) return name; const at = Math.max(...[' ', '-', '\u2013'].map((x) => name.lastIndexOf(x, n))); return (at > 3 ? name.slice(0, at) : name.split(/[ \u2013-]/)[0]!).replace(/(?:[\s-]+(?:des|de|du|la|le|of|and))+$/i, '').replace(/[\s,'\u2013-]+$/, ''); };
/** Canada's own short names, for a title with no room for the whole one: a Glenwood is in BC and in NL. */
const PROVINCE: Record<string, string> = { 'Alberta': 'AB', 'British Columbia': 'BC', 'Manitoba': 'MB', 'New Brunswick': 'NB', 'Newfoundland and Labrador': 'NL', 'Northwest Territories': 'NT', 'Nova Scotia': 'NS', 'Nunavut': 'NU', 'Ontario': 'ON', 'Prince Edward Island': 'PE', 'Quebec': 'QC', 'Saskatchewan': 'SK', 'Yukon': 'YT' };
export const titleOf = (full: string, place?: Place, after = 'What to Know Before You Book'): string => {
  const fits = (t: string) => t.length >= 20 && t.length <= 60;
  // two places of one province with the same name: the larger city nearby says which one
  if (place?.near) for (const x of [full, shorter(full)]) for (const t of [`${x} in ${place.name} near ${place.near}`, `${x} near ${place.near}`]) if (fits(t)) return t;
  const code = place && place.feature !== 'region' && place.feature !== 'country' ? PROVINCE[place.regionName] : undefined;
  const at = (x: string) => (code ? [`${x} in ${place!.name}, ${place!.regionName}`, `${x} in ${place!.name}, ${code}`] : place ? [`${x} in ${place.name}`] : [x]);
  const whole = at(full);
  for (const t of whole) if (fits(t)) return t; // the brand is added only where it still fits (features/seo/meta.ts)
  const core = place || full.length > 40 ? shorter(full) : full;
  if (!place) { const long = `${core}: ${after}`; return core.length >= 20 || long.length > 60 ? clip(core.length >= 20 ? core : long, 60).replace(/\.$/, '') : long; }
  for (const t of [...at(core), `${core} in ${place.name}`, `${core} in ${place.name.replace(/^Saint(e?)-/, 'St$1-')}`]) if (fits(t)) return t;
  // the place gives way before the choice does: two pages of one place never end up with the same title
  const tail = ` in ${shortPlace(place.name, Math.max(12, Math.min(24, 56 - core.length)))}`, t = `${clip(core, 60 - tail.length).replace(/\.$/, '')}${tail}`;
  return t.length >= 20 ? t : `${t}: ${after}`;
};

// ---- synonyms ---------------------------------------------------------------------------------------------------------
type Aliased = { item: Item; text: string };
const aliasMap = (brand: Brand): Map<string, Aliased> => {
  const items = [...brand.families.flatMap((f) => f.dims.flatMap((d) => d.items)), ...brand.compare.flatMap((g) => g.items)];
  const taken = new Set(items.map((i) => i.slug)); const out = new Map<string, Aliased>();
  for (const it of items) for (const a of it.aliases ?? []) { const k = slugify(a); if (k && !taken.has(k) && !out.has(k)) out.set(k, { item: it, text: a }); }
  return out;
};
const aliasCache = new WeakMap<Brand, Map<string, Aliased>>();
const aliasesOf = (b: Brand) => aliasCache.get(b) ?? (aliasCache.set(b, aliasMap(b)), aliasCache.get(b)!);

// ---- page building ----------------------------------------------------------------------------------------------------
interface Ctx { brand: Brand; kind: 'family' | 'compare'; fam?: Family; sel: Item[]; group?: CompareGroup; uc?: UseCase; place?: Place; basePath: string; alias?: Aliased }
const ucBy = (b: Brand, s: string) => b.useCases.find((u) => u.slug === s) ?? null;

/** What we know of a place. `whole`: its own page says all of it; every other page about the place keeps the people and the nearest
 * places, and says what Boook does there once, in its lead (almash REQ-112: the pages of one place repeated each other). */
function placeBlock(ctx: Ctx, p: Place, whole = false): { sections: Section[]; sentence: string; faq: { question: string; answer: string } | null; facts: number } {
  const { brand } = ctx; const idx = placeIndex(); const sv = brand.serve(p); const near = idx.nearby(p, 8);
  const kind = p.feature === 'neighbourhood' ? 'neighbourhood' : p.feature;
  const where = p.feature === 'country' ? '' : ` in ${p.feature === 'region' ? p.countryName : (p.regionName || p.countryName)}`;
  const rows: string[] = [`${p.name} is a ${kind}${where}.`];
  if (p.population !== null) rows.push(`Population: ${p.population.toLocaleString('en-CA')} people (GeoNames).`);
  if (p.lat !== null && p.lng !== null) rows.push(`Position: ${p.lat.toFixed(3)}, ${p.lng.toFixed(3)}.`);
  for (const n of near.slice(0, 5)) rows.push(`${n.place.name} is about ${n.km < 1 ? 'under 1 km' : `${Math.round(n.km)} km`} away.`);
  const ar = idx.around(p, 12).filter((a) => a.km <= 40); if (ar.length) rows.push(`Other areas close by: ${ar.map((a) => `${a.name} (${a.km < 1 ? 'under 1 km' : `${Math.round(a.km)} km`})`).join(', ')}.`);
  const facts = rows.length + 1;
  if (!whole) return { sections: [{ h: `About ${p.name}`, ul: rows.filter((t) => !/^(Position|Other areas close by): /.test(t)) }], sentence: sv.line, faq: null, facts };
  const sections: Section[] = [{ h: `About ${p.name}`, ul: rows }, { h: sv.served ? `${brand.name} in ${p.name}` : `${brand.name} and ${p.name}: coming soon`, p: [sv.line] }];
  return { sections, sentence: sv.line, faq: { question: sv.served ? `Does ${brand.name} work in ${p.name}?` : `Is ${brand.name} available in ${p.name}?`, answer: sv.line }, facts };
}

/** "What should I know about condos?", "How does it work with parking?", "What should I know about studio apartments?" */
const ask = (fam: Family | undefined, sel: Item[], it: Item): string => (/^(for|by|in|with|on|at|from|to|near|without|that)\b/.test(it.text) ? `How does it work ${it.text}?`
  : `What should I know about ${fam?.slug === 'stays' && it !== sel[0] ? `${it.text} ${sel[0]!.text}` : it.text}?`);

function build(ctx: Ctx): GridPage {
  const { brand, kind, fam, sel, group, uc, place, basePath, alias } = ctx;
  const phrase = kind === 'family' ? fam!.phrase(sel) : `${sel[0]!.text} or ${sel[1]!.text}`;
  const subject = kind === 'family' ? phrase : `${sel[0]!.name} vs ${sel[1]!.name}`;
  const h1Core = kind === 'family' ? cap(phrase) : `${sel[0]!.name} vs ${sel[1]!.name}`;
  const h1 = `${h1Core}${uc ? ` for ${uc.audience}` : ''}${place ? ` in ${placeLabel(place)}` : ''}`;
  const titleCore = `${h1Core}${uc ? ` for ${cap(uc.audience)}` : ''}`;
  const path = `${basePath}${uc ? `/for/${uc.slug}` : ''}${place ? `/in/${place.slug}` : ''}`;
  const sections: Section[] = []; const faqs: GridPage['faqs'] = []; let facts = 2;
  const ucLead = uc ? `${uc.blurb} ` : '';
  const pb = place ? placeBlock(ctx, place) : null;
  const lead = clip([
    `${cap(subject)}${place ? ` in ${placeLabel(place)}` : ''}${uc ? ` for ${uc.audience}` : ''}: ${sel.map((i) => i.blurb).filter(Boolean).slice(0, 2).join(' ')}`, ucLead + (pb ? pb.sentence : brand.about)
  ].join(' '), 700);
  if (alias) faqs.push({ question: `Is ${alias.text} the same as ${alias.item.name.toLowerCase()}?`, answer: `Yes. ${cap(alias.text)} is another name for ${alias.item.name.toLowerCase()}. ${alias.item.blurb}` });
  for (const it of sel) { if (!it.blurb) continue; sections.push({ h: cap(it.name), p: [it.blurb], ul: it.tips.length ? it.tips : undefined }); facts += 1 + it.tips.length + it.facts.length; faqs.push({ question: ask(fam, sel, it), answer: `${it.blurb}${it.tips[0] ? ` ${it.tips[0]}` : ''}` }); }
  if (uc) { sections.push({ h: `Planning this for ${uc.audience}`, p: [uc.blurb], ul: uc.tips }); facts += 1 + uc.tips.length; faqs.push({ question: `Is this a good fit for ${uc.audience}?`, answer: `${uc.blurb} ${uc.tips[0] ?? ''}`.trim() }); }
  if (pb) { sections.push(...pb.sections); facts += pb.facts; }
  let table: GridPage['table'];
  if (kind === 'compare') {
    const labels = [...new Set(sel.flatMap((i) => i.facts.map(([k]) => k)))];
    const val = (i: Item, k: string) => i.facts.find(([x]) => x === k)?.[1] ?? 'Not stated';
    table = { caption: `${sel[0]!.name} and ${sel[1]!.name} side by side`, head: ['', sel[0]!.name, sel[1]!.name], rows: labels.map((k) => [k, val(sel[0]!, k), val(sel[1]!, k)]) }; facts += labels.length;
  } else {
    const rows = sel.flatMap((i) => i.facts.map(([k, v]) => [`${i.name}: ${k}`, v])); if (rows.length) { table = { caption: `${cap(phrase)}: the facts`, head: ['Item', 'Detail'], rows }; }
  }
  // ---- links: up, down, across, the same page in neighbouring places, the use cases
  const links: GridPage['links'] = []; const root = kind === 'family' ? `/${fam!.slug}` : `/compare/${group!.slug}`; const tail = `${place ? `/in/${place.slug}` : ''}`;
  if (kind === 'family') {
    const up = sel.slice(0, -1).map((_, i) => { const s2 = sel.slice(0, i + 1); return { href: `${root}/${s2.map((x) => x.slug).join('/')}${tail}`, label: cap(fam!.phrase(s2)) }; });
    const down = fam!.dims[sel.length] ? fam!.dims[sel.length]!.items.filter((it) => it.text && (!fam!.valid || fam!.valid([...sel, it]))).map((it) => ({ href: `${basePath}/${it.slug}${tail}`, label: cap(fam!.phrase([...sel, it])) })) : [];
    const sib = fam!.dims[sel.length - 1]!.items.filter((s) => s.slug !== sel[sel.length - 1]!.slug && (!fam!.valid || fam!.valid([...sel.slice(0, -1), s]))).slice(0, 8).map((it) => { const s2 = [...sel.slice(0, -1), it]; return { href: `${root}/${s2.map((x) => x.slug).join('/')}${tail}`, label: cap(fam!.phrase(s2)) }; });
    links.push({ title: 'Wider', links: [{ href: root, label: fam!.name }, ...up] });
    if (down.length) links.push({ title: 'Narrow it down', links: down });
    if (sib.length) links.push({ title: 'Other choices', links: sib });
  } else {
    links.push({ title: 'More comparisons', links: group!.items.filter((i) => i.slug !== sel[0]!.slug && i.slug !== sel[1]!.slug).slice(0, 6).map((i) => ({ href: `/compare/${group!.slug}/${[sel[0]!.slug, i.slug].sort().join('-vs-')}${tail}`, label: `${sel[0]!.name} vs ${i.name}` })) });
  }
  if (fam?.related) links.push(...fam.related);
  if (!uc && !(fam?.noOccasions)) links.push({ title: 'By use case', links: brand.useCases.map((u) => ({ href: `${basePath}/for/${u.slug}${tail}`, label: `${h1Core} for ${u.audience}` })) });
  if (place) {
    const idx = placeIndex(); const near = idx.nearby(place, 8).filter((n) => (fam?.scope ? fam.scope(n.place) : true));
    const ucPart = uc ? `/for/${uc.slug}` : '';
    if (near.length) links.push({ title: `${h1Core} near ${place.name}`, links: near.map((n) => ({ href: `${basePath}${ucPart}/in/${n.place.slug}`, label: `${h1Core} in ${n.place.name}` })) });
    links.push({ title: `More in ${place.name}`, links: [{ href: `/in/${place.slug}`, label: `${brand.name} in ${place.name}` }, ...(place.parent ? [{ href: `${basePath}${ucPart}/in/${place.parent}`, label: `${h1Core} in ${placeBySlug(place.parent)?.name ?? ''}` }] : [])] });
  }
  const rawDesc = `${h1}. ${sel.map((i) => i.blurb).filter(Boolean).join(' ')} ${pb ? pb.sentence : ''}`.replace(/\s+/g, ' ').trim();
  const description = clip(rawDesc.length < 70 ? `${rawDesc} ${brand.about}` : rawDesc, 160);
  const trail: GridPage['trail'] = [['Home', '/'], [kind === 'family' ? fam!.name : 'Compare', kind === 'family' ? root : '/compare'], ...(sel.length > 1 && kind === 'family' ? sel.slice(0, -1).map((s, i) => [cap(s.name), `${root}/${sel.slice(0, i + 1).map((x) => x.slug).join('/')}`] as [string, string]) : []), [kind === 'compare' ? `${sel[0]!.name} vs ${sel[1]!.name}` : cap(sel[sel.length - 1]!.name)]];
  return { path, canonical: path, title: titleOf(titleCore, place ?? undefined, kind === 'compare' ? 'Side by Side' : fam!.slug === 'host' ? 'What to Know Before You List' : undefined), description, h1, lead, trail, sections, table, faqs: faqs.slice(0, 8), links, cta: kind === 'family' ? fam!.cta : brand.cta, facts, credit: place ? creditFor(place) : null };
}

function hubPage(brand: Brand, place: Place): GridPage {
  const idx = placeIndex(); const sv = brand.serve(place); const kids = idx.children(place, 24); const near = idx.nearby(place, 12); const pb = placeBlock({ brand, kind: 'family', sel: [], basePath: '' }, place, true);
  const top = brand.families.filter((f) => !f.scope || f.scope(place)).flatMap((f) => f.dims[0]!.items.slice(0, 4).map((it) => ({ href: `/${f.slug}/${it.slug}/in/${place.slug}`, label: `${cap(f.phrase([it]))} in ${place.name}` })));
  return {
    path: `/in/${place.slug}`, canonical: `/in/${place.slug}`, title: titleOf(`${brand.name}: Pages for ${place.name}`), h1: `${brand.name} in ${placeLabel(place)}`,
    description: clip(`${brand.name} in ${placeLabel(place)}: ${sv.line}`, 160), lead: `${sv.line} ${brand.about}`, trail: [['Home', '/'], ['Places', '/in'], [place.name]],
    sections: pb.sections, faqs: pb.faq ? [pb.faq] : [],
    links: [{ title: `Popular in ${place.name}`, links: top }, ...(near.length ? [{ title: 'Nearby places', links: near.map((n) => ({ href: `/in/${n.place.slug}`, label: `${brand.name} in ${n.place.name}` })) }] : []), ...(kids.length ? [{ title: place.feature === 'country' ? 'Regions' : 'Places inside', links: kids.map((q) => ({ href: `/in/${q.slug}`, label: `${brand.name} in ${q.name}` })) }] : [])],
    cta: brand.cta, facts: pb.facts + 2, credit: creditFor(place)
  };
}

function ucHub(brand: Brand, u: UseCase, place?: Place): GridPage {
  const pb = place ? placeBlock({ brand, kind: 'family', sel: [], basePath: '' }, place) : null; const tail = place ? `/in/${place.slug}` : '';
  const h1 = `${brand.name} for ${u.audience}${place ? ` in ${placeLabel(place)}` : ''}`;
  return {
    path: `/for/${u.slug}${tail}`, canonical: `/for/${u.slug}${tail}`, title: titleOf(`${brand.name} for ${cap(u.audience)}`, place ?? undefined), h1, description: clip(`${h1}. ${u.blurb} ${pb?.sentence ?? ''}`, 160),
    lead: clip(`${u.blurb} ${pb ? pb.sentence : brand.about}`, 700), trail: [['Home', '/'], ['Use cases', '/for'], [cap(u.audience)]],
    sections: [{ h: `Planning this for ${u.audience}`, p: [u.blurb], ul: u.tips }, ...(pb?.sections ?? [])], faqs: [{ question: `Is ${brand.name} a good fit for ${u.audience}?`, answer: `${u.blurb} ${u.tips[0] ?? ''}`.trim() }],
    links: [{ title: `${cap(u.audience)}: choices`, links: brand.families.filter((f) => !f.noOccasions).flatMap((f) => f.dims[0]!.items.map((it) => ({ href: `/${f.slug}/${it.slug}/for/${u.slug}${tail}`, label: `${cap(f.phrase([it]))} for ${u.audience}` }))) }, { title: 'Other use cases', links: brand.useCases.filter((o) => o.slug !== u.slug).map((o) => ({ href: `/for/${o.slug}${tail}`, label: `${brand.name} for ${o.audience}` })) }],
    cta: brand.cta, facts: 4 + u.tips.length + (pb?.facts ?? 0), credit: place ? creditFor(place) : null
  };
}

function areasPage(brand: Brand, a: Place, b: Place, km: number): GridPage {
  const sa = brand.serve(a), sb = brand.serve(b); const near = placeIndex().nearby(a, 6);
  const dist = km < 1 ? 'under 1 km' : `about ${Math.round(km)} km`;
  const row = (label: string, f: (p: Place) => string): string[] => [label, f(a), f(b)];
  return {
    path: `/compare/areas/${a.slug}/vs/${b.slug}`, canonical: `/compare/areas/${a.slug}/vs/${b.slug}`, title: titleOf(`${a.name} vs ${b.name}: ${brand.name}`), h1: `${a.name} vs ${b.name}`,
    description: clip(`${a.name} and ${b.name} are ${dist} apart. ${sa.line} ${sb.line}`, 160), lead: clip(`${a.name} and ${b.name} are ${dist} apart. ${sa.line} ${sb.line}`, 700), trail: [['Home', '/'], ['Compare', '/compare'], [`${a.name} vs ${b.name}`]],
    table: { caption: `${a.name} and ${b.name} side by side`, head: ['', a.name, b.name], rows: [row('Place type', (p) => p.feature), row('Region', (p) => p.regionName || p.countryName), row('Population', (p) => (p.population !== null ? p.population.toLocaleString('en-CA') : 'Not stated')), row('Position', (p) => (p.lat !== null ? `${p.lat.toFixed(3)}, ${p.lng!.toFixed(3)}` : 'Not stated')), row(brand.name, (p) => (brand.serve(p).served ? 'Available' : 'Coming soon'))] },
    sections: [{ h: `${a.name}`, p: [sa.line] }, { h: `${b.name}`, p: [sb.line] }], faqs: [{ question: `How far is ${a.name} from ${b.name}?`, answer: `${cap(dist)}, in a straight line between the two positions in the place data.` }],
    links: [{ title: 'Places', links: [{ href: `/in/${a.slug}`, label: `${brand.name} in ${a.name}` }, { href: `/in/${b.slug}`, label: `${brand.name} in ${b.name}` }] }, ...(near.length ? [{ title: `Near ${a.name}`, links: near.map((n) => ({ href: `/compare/areas/${a.slug}/vs/${n.place.slug}`, label: `${a.name} vs ${n.place.name}` })) }] : [])],
    cta: brand.cta, facts: 12, credit: creditFor(a)
  };
}

/** "Any size", "Any stay length": the choice that chooses nothing. */
const isAny = (it: Item): boolean => it.slug.startsWith('any-');
/** Boook's grid is Canada, so "condo rentals in Canada" is the page "condo rentals" again: the one without a place is kept (one page a query). */
const NATIONAL = '/in/canada';
const oneNational = (r: Resolved, place: Place | null): Resolved => (place?.slug === 'canada' && r.page.path.endsWith(NATIONAL) ? { index: false, page: { ...r.page, canonical: r.page.canonical.slice(0, -NATIONAL.length) } } : r);
/** The one indexing gate, for the page's robots tag and for the sitemap. `choices` is how many items the address picks. In a place only a
 * one-choice page is offered: "2-bedroom condos in Barrie" and "3-bedroom condos in Barrie" say 9 words in 10 the same (almash REQ-112).
 * The others stay served and linked, and one that people found in search stays in it (server/earned.ts). */
export const indexable = (place: Place | null, choices: number): boolean =>
  !place || (placeIndex().coreSet.has(place.slug) && choices <= 1);

// ---- resolving an address -----------------------------------------------------------------------------------------------
export function resolve(brand: Brand, path: string): Resolved | null {
  const segs = path.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean); if (!segs.length) return null;
  const idx = placeIndex();
  if (segs[0] === 'in') { const p = segs.length === 2 ? placeBySlug(segs[1]!) : null; return p ? { page: hubPage(brand, p), index: idx.coreSet.has(p.slug) } : null; }
  if (segs[0] === 'compare' && segs[1] === 'areas') {
    if (segs.length !== 5 || segs[3] !== 'vs') return null; const a = placeBySlug(segs[2]!), b = placeBySlug(segs[4]!); if (!a || !b) return null;
    const hit = idx.nearby(a, 8).find((n) => n.place.slug === b.slug); return hit ? { page: areasPage(brand, a, b, hit.km), index: false } : null;
  }
  let place: Place | null = null; let uc: UseCase | null = null;
  const inAt = segs.lastIndexOf('in'); if (inAt >= 1 && inAt === segs.length - 2) { place = placeBySlug(segs[inAt + 1]!); if (!place) return null; segs.length = inAt; }
  const forAt = segs.lastIndexOf('for'); if (forAt >= 1 && forAt === segs.length - 2) { uc = ucBy(brand, segs[forAt + 1]!); if (!uc) return null; segs.length = forAt; }
  if (segs[0] === 'for') { if (segs.length !== 2) return null; const u = ucBy(brand, segs[1]!); return u ? oneNational({ page: ucHub(brand, u, place ?? undefined), index: !place }, place) : null; }   // an occasion says the same in every town: only its page with no place is offered
  if (uc && segs.length === 0) return null;
  const aliases = aliasesOf(brand); let alias: Aliased | undefined;
  const canon = segs.map((s, i) => { if (i === 0) return s; const a = aliases.get(s); if (!a) return s; alias = alias ?? a; return a.item.slug; });
  const fullBase = (): string => `/${canon.join('/')}`;
  if (canon[0] === 'compare') {
    const g = brand.compare.find((x) => x.slug === canon[1]); const m = canon.length === 3 ? /^(.+)-vs-(.+)$/.exec(canon[2]!) : null; if (!g || !m) return null;
    const a = g.items.find((i) => i.slug === m[1]), b = g.items.find((i) => i.slug === m[2]); if (!a || !b || a.slug >= b.slug) return null;
    const page = build({ brand, kind: 'compare', sel: [a, b], group: g, uc: uc ?? undefined, place: place ?? undefined, basePath: fullBase() });
    return oneNational({ page, index: !alias && !uc && indexable(place, 2) }, place);
  }
  const fam = brand.families.find((f) => f.slug === canon[0]); if (!fam || canon.length < 2 || canon.length - 1 > fam.dims.length) return null;
  const sel: Item[] = [];
  for (let i = 1; i < canon.length; i++) { const it = fam.dims[i - 1]!.items.find((x) => x.slug === canon[i]); if (!it) return null; sel.push(it); }
  if (fam.valid && !fam.valid(sel)) return null;
  if ((fam.noOccasions && uc) || (place && fam.scope && !fam.scope(place))) return null;
  const page = build({ brand, kind: 'family', fam, sel, uc: uc ?? undefined, place: place ?? undefined, basePath: fullBase(), alias });
  // "condos, any size" is the condos page again: search engines are sent to that one
  let n = sel.length; while (n > 1 && isAny(sel[n - 1]!)) n--;
  if (n < sel.length) page.canonical = page.path.replace(fullBase(), `/${canon.slice(0, n + 1).join('/')}`);
  return oneNational({ page, index: !alias && !uc && n === sel.length && indexable(place, sel.length) && (!place || page.facts >= 8) }, place);   // with no place it is the national page (oneNational), so it stays in
}

/** An address whose choices do not exist together ("7-bedroom tiny homes") goes to the longest part of it that does. */
export function widerPath(brand: Brand, path: string): string | null {
  const segs = path.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean); const inAt = segs.lastIndexOf('in');
  const tail = inAt >= 1 && inAt === segs.length - 2 ? segs.splice(inAt) : []; const forAt = segs.lastIndexOf('for');
  if (forAt >= 1 && forAt === segs.length - 2) segs.length = forAt;
  const fam = brand.families.find((f) => f.slug === segs[0]); if (!fam?.valid) return null;
  const sel = segs.slice(1).map((s, i) => fam.dims[i]?.items.find((x) => x.slug === s || x.aliases?.some((a) => slugify(a) === s)));
  if (!sel.length || sel.some((x) => !x)) return null;
  for (let n = sel.length - 1; n >= 1; n--) if (fam.valid(sel.slice(0, n) as Item[])) return `/${[fam.slug, ...sel.slice(0, n).map((x) => x!.slug), ...tail].join('/')}`;
  return null;
}

// ---- counts and sitemap addresses -------------------------------------------------------------------------------------
/** Every base page: the family prefixes, the comparisons and the use-case hubs. */
export function basePaths(brand: Brand): string[] {
  const out: string[] = [];
  for (const f of brand.families) {
    const walk = (prefix: Item[], depth: number): void => {
      if (depth > f.dims.length) return;
      for (const it of f.dims[depth - 1]!.items) { const sel = [...prefix, it]; if (f.valid && !f.valid(sel)) continue; out.push(`/${f.slug}/${sel.map((s) => s.slug).join('/')}`); walk(sel, depth + 1); }
    };
    walk([], 1);
  }
  for (const g of brand.compare) for (const a of g.items) for (const b of g.items) if (a.slug < b.slug) out.push(`/compare/${g.slug}/${a.slug}-vs-${b.slug}`);
  for (const u of brand.useCases) out.push(`/for/${u.slug}`);
  return out;
}
/** The sitemap core with no place: a family page with up to two choices, every comparison and every occasion hub. In a place: the one-choice family pages. Longer combinations are served, linked and not listed. */
const coreBaseCache = new WeakMap<Brand, string[]>();
export const coreBases = (brand: Brand): string[] => coreBaseCache.get(brand) ?? (coreBaseCache.set(brand, basePaths(brand).filter((b) => b.split('/').filter(Boolean).length <= 3 && !/\/any-[a-z]+$/.test(b))), coreBaseCache.get(brand)!);
const baseCache = new WeakMap<Brand, string[]>();
export const bases = (brand: Brand): string[] => baseCache.get(brand) ?? (baseCache.set(brand, basePaths(brand)), baseCache.get(brand)!);
export const CORE_FILE = 50_000;
export const corePlaces = (): Place[] => placeIndex().core;
// Blocks, each every base in every place: the towns take the one-choice pages, a province those that say enough.
type Block = { bases: string[]; places: Place[] };
const blockCache = new WeakMap<Brand, Block[]>();
const blocks = (brand: Brand): Block[] => {
  const hit = blockCache.get(brand); if (hit) return hit;
  const one = coreBases(brand).filter((b) => b.split('/').filter(Boolean).length === 2 && !b.startsWith('/for/'));
  // a province has few facts of its own, so each of its pages is asked whether it says enough (resolve does the same for its robots tag)
  const wide = corePlaces().filter((p) => p.slug !== 'canada' && (p.feature === 'region' || p.feature === 'country'));
  const out: Block[] = [...wide.map((p) => ({ bases: one.filter((b) => resolve(brand, `${b}/in/${p.slug}`)?.index), places: [p] })).filter((b) => b.bases.length),
    { bases: one, places: corePlaces().filter((p) => p.slug !== 'canada' && !wide.includes(p)) }];
  blockCache.set(brand, out); return out;
};
export const coreCount = (brand: Brand): number => blocks(brand).reduce((n, b) => n + b.bases.length * b.places.length, 0);
export const coreFiles = (brand: Brand): number => Math.ceil(coreCount(brand) / CORE_FILE);
/** The i-th indexed address of the core, place by place. */
export const coreUrl = (brand: Brand, i: number): string => {
  let n = i;
  for (const b of blocks(brand)) { const size = b.bases.length * b.places.length; if (n < size) return `${b.bases[n % b.bases.length]}/in/${b.places[Math.floor(n / b.bases.length)]!.slug}`; n -= size; }
  throw new Error('No such address in the core.');
};
/** How many addresses the grammar can serve: bases x synonyms x use cases x (no place + every place), plus hubs and area pairs. Arithmetic, nothing is stored. */
export function addressable(brand: Brand): { bases: number; places: number; total: number; core: number } {
  const places = placeIndex().all.length; const occ = 1 + brand.useCases.length;
  const variants = (it: Item): number => 1 + (it.aliases ?? []).filter((a) => aliasesOf(brand).get(slugify(a))?.item === it).length;
  let total = 0; let baseCount = 0;
  for (const f of brand.families) {
    const fp = f.scope ? placeIndex().all.filter(f.scope).length : places;
    const walk = (prefix: Item[], weight: number, depth: number): void => {
      if (depth > f.dims.length) return;
      for (const it of f.dims[depth - 1]!.items) {
        const sel = [...prefix, it]; if (f.valid && !f.valid(sel)) continue;
        const w = weight * variants(it); total += w * (f.noOccasions ? 1 : occ) * (1 + fp); baseCount += 1; walk(sel, w, depth + 1);
      }
    };
    walk([], 1, 1);
  }
  for (const g of brand.compare) for (const a of g.items) for (const b of g.items) if (a.slug < b.slug) { total += variants(a) * variants(b) * occ * (1 + places); baseCount += 1; }
  total += brand.useCases.length * (1 + places); baseCount += brand.useCases.length;
  return { bases: baseCount, places, total: total + places + places * 8, core: coreCount(brand) };
}

/** IndexNow: the grid is too large to queue, so each day a window of the core addresses is sent (2,000 a day), the window moving with the date. */
export const INDEXNOW_DAILY = 2_000;
export function indexNowWindow(brand: Brand, day: number, size = INDEXNOW_DAILY): string[] {
  const total = coreCount(brand); if (!total) return [];
  const start = (day * size) % total; return Array.from({ length: Math.min(size, total) }, (_, i) => coreUrl(brand, (start + i) % total));
}
