import { test } from 'node:test';
import assert from 'node:assert/strict';
import { htmlToDoc, type Block } from './blocks.ts';

// Public-content fixtures: the server-rendered shape of the site's own sections (src/features/site/home, ContentPage,
// the kit's seo-viz board), with the same class names, svg icons and words. No private data.
const O = 'https://boook.ca';
const doc = (h: string, p: string) => htmlToDoc(`<html><head><title>Page | BOOOK</title></head><body><header><a href="/">BOOOK</a></header><main>${h}</main><footer><p>Foot</p></footer></body></html>`, p, O);
const kinds = (d: { blocks: Block[] }) => d.blocks.map((b) => b.type);
const icon = (n: string) => `<svg class="lucide lucide-${n} w-10 h-10 text-[#C9A84C] mb-6" viewBox="0 0 24 24"><path d="M1 1"></path></svg>`;

const HOME = `
<section class="py-24 px-6 bg-white"><div class="container mx-auto"><div class="grid md:grid-cols-3 gap-8">
  <div class="p-8 border border-gray-200 bg-white">${icon('house')}<h2 class="text-xl">Property Management</h2><p class="text-gray-600">Full-service Airbnb management. Listing to payout.</p></div>
  <div class="p-8 border border-gray-200 bg-white">${icon('car')}<h2 class="text-xl">Vehicle Management</h2><p>Day to day rental operations. Your car earns while it sits.</p></div>
  <div class="p-8 border border-gray-200 bg-white">${icon('sparkles')}<h2 class="text-xl">Concierge Services</h2><p>Premium experiences for your guests.</p></div>
</div></div></section>
<section class="py-24 px-6 bg-[#F8F7F5]"><div class="container mx-auto">
  <div class="mb-16"><p class="text-sm font-medium text-[#C9A84C] tracking-widest uppercase mb-3">For Guests</p><h2 class="text-3xl">Stay somewhere that feels like home</h2></div>
  <div class="grid md:grid-cols-2 lg:grid-cols-4 gap-10">
    <div>${icon('star')}<h3>Curated Properties</h3><p class="text-sm">Hand-picked homes.</p></div>
    <div>${icon('map-pin')}<h3>Prime Locations</h3><p class="text-sm">Best neighbourhoods.</p></div>
    <div>${icon('key')}<h3>Seamless Check-In</h3><p class="text-sm">Keyless entry.</p></div>
    <div>${icon('headphones')}<h3>24/7 Guest Support</h3><p class="text-sm">Real humans.</p></div>
  </div>
  <div class="mt-12"><a class="inline-flex items-center gap-2 bg-[#0A0A0A] text-white px-8 py-4 font-semibold" href="/book">Browse Stays</a></div>
</div></section>
<section class="py-4 bg-[#0A0A0A]"><ul class="container flex flex-wrap justify-center text-sm font-medium text-white/60 uppercase tracking-widest"><li>7+ Years Property Rental</li><li>9+ Years Maintenance</li><li>GTA + USA Markets</li></ul></section>
<div class="py-8 bg-[#F8F7F5] text-[#CCCCCC]"><div class="flex justify-center items-center gap-3"><div class="w-2 h-2 rounded-full border border-current"></div><div class="w-2 h-2 rounded-full border border-current"></div><div class="w-2 h-2 rounded-full border border-current"></div></div></div>
<section id="calculator" class="py-24 px-6" style="background-color:#F8F7F5"><h2>What could you be earning?</h2><button type="button">Property</button><input type="range"></section>
<section class="py-24 px-6 bg-[#0A0A0A]"><div class="text-center mb-16"><h2 class="text-white">How It Works</h2></div><div class="grid md:grid-cols-3 gap-12">
  <div class="relative"><span class="text-8xl">1</span><div class="relative pt-10"><h3>You List</h3><p>Share your property or vehicle with us</p></div></div>
  <div class="relative"><span class="text-8xl">2</span><div class="relative pt-10"><h3>We Manage</h3><p>We handle everything.</p></div></div>
  <div class="relative"><span class="text-8xl">3</span><div class="relative pt-10"><h3>You Earn</h3><p>Receive monthly payouts.</p></div></div>
</div></section>
<section class="bg-[#0A0A0A]"><div class="flex flex-col md:flex-row">
  <div class="flex-1 py-20 px-12"><h2 class="text-white">Start Earning</h2><p class="text-white/60">For property and vehicle owners</p><div><a class="inline-block px-8 py-4 bg-white text-[#0A0A0A] font-medium" href="/owners">For Owners</a></div></div>
  <div class="flex-1 py-20 px-12"><h2 class="text-white">Browse &amp; Book</h2><p class="text-white/60">Properties, vehicles, experiences</p><div><a class="inline-block px-8 py-4 border border-white text-white font-medium hover:bg-white" href="/book">Explore Listings</a></div></div>
</div></section>`;

test('home: feature grids, eyebrow, ticker, dots, steps, calculator widget and call to action bands', () => {
  const d = doc(HOME, '/');
  const k = kinds(d);
  assert.deepEqual(k, ['features', 'eyebrow', 'heading', 'features', 'button', 'ticker', 'dots', 'widget', 'heading', 'steps', 'cta', 'cta']);
  const f = d.blocks[0] as Extract<Block, { type: 'features' }>;
  assert.equal(f.variant, 'card'); assert.equal(f.cols, 3);
  assert.deepEqual(f.items.map((i) => i.icon), ['house', 'car', 'sparkles']);
  const g = d.blocks[3] as Extract<Block, { type: 'features' }>;
  assert.equal(g.variant, 'plain'); assert.equal(g.cols, 4); assert.equal(g.tone, 'paper'); assert.equal(g.items[3]!.title, '24/7 Guest Support');
  assert.equal(d.blocks[1]!.tone, 'paper');
  assert.deepEqual((d.blocks[5] as { items: string[] }).items, ['7+ Years Property Rental', '9+ Years Maintenance', 'GTA + USA Markets']);
  assert.equal(d.blocks[5]!.tone, 'dark');
  assert.deepEqual((d.blocks[9] as Extract<Block, { type: 'steps' }>).items.map((s) => s.n), ['1', '2', '3']);
  assert.equal(d.blocks[9]!.tone, 'dark');
  assert.deepEqual(d.blocks[10], { type: 'cta', title: 'Start Earning', text: 'For property and vehicle owners', label: 'For Owners', href: '/owners', style: 'solid', tone: 'dark' });
  assert.equal((d.blocks[11] as { style: string }).style, 'outline');
  assert.deepEqual(d.sticky, { label: 'Browse Stays', href: '/book' });
});

test('about: content page with breadcrumb, lead, headings, bold and links', () => {
  const d = doc(`<div class="pt-20"><section class="py-20 px-6 bg-background"><div class="container"><nav aria-label="Breadcrumb"><a href="/">Home</a> / <span aria-current="page">About BOOOK</span></nav>
    <h1>About BOOOK</h1><p class="text-lg">BOOOK is where a stay comes together.</p>
    <div class="space-y-4"><h2>For guests</h2><p>See <a href="/book">what you can <strong>book</strong></a> or <em>browse</em> <a href="/rentals">rentals by place</a>.</p>
    <h2>How a stay works</h2><ul class="list-disc"><li>You send a request.</li><li>You accept the offer.</li></ul></div></div></section></div>`, '/about');
  assert.deepEqual(kinds(d), ['breadcrumb', 'hero', 'heading', 'paragraph', 'heading', 'list']);
  assert.equal((d.blocks[1] as { sub?: string }).sub, 'BOOOK is where a stay comes together.');
  const p = d.blocks[3] as Extract<Block, { type: 'paragraph' }>;
  assert.ok(p.runs.some((r) => r.href === '/book' && r.b === 1 && r.t === 'book'));
  assert.ok(p.runs.some((r) => r.i === 1 && r.t === 'browse'));
  assert.equal(d.sticky, undefined);
});

test('faq: every question is an accordion item and the closing link stays', () => {
  const d = doc(`<section class="py-20"><nav aria-label="Breadcrumb"><a href="/">Home</a></nav><h1>Questions and answers</h1><p>Plain words.</p>
    <details><summary>How much is the deposit?</summary><p>A hold on your card.</p></details><details><summary>Can I cancel?</summary><p>Yes, see the <a href="/cancellation-policy">policy</a>.</p></details>
    <h2>Still have a question?</h2><p>Read the <a href="/guide">guest guide</a>.</p></section>`, '/faq');
  assert.deepEqual(kinds(d), ['breadcrumb', 'hero', 'faq', 'heading', 'paragraph']);
  assert.equal((d.blocks[2] as Extract<Block, { type: 'faq' }>).items.length, 2);
});

test('legal page (privacy): headings, lists and no buttons or sticky bar', () => {
  const d = doc(`<h1>Privacy</h1><p>We keep your data safe.</p><h2>What we collect</h2><ul><li>Your name</li><li>Your <a href="mailto:hello@example.test">email</a></li></ul><h2>Contact</h2><p>Write to <a href="mailto:hello@example.test">hello@example.test</a>.</p>`, '/privacy');
  assert.deepEqual(kinds(d), ['hero', 'heading', 'list', 'heading', 'paragraph']);
  assert.equal(d.sticky, undefined);
});

const KIT = `
<div class="min-h-dvh bg-white pt-24"><div class="container seo-body">
<nav aria-label="Breadcrumb"><a href="/in">Places</a> / <span>Toronto</span></nav>
<h1>Places to stay in Toronto</h1><p class="text-lg">Stays, cars and boats in Toronto.</p>
<p class="mb-10"><a class="inline-block px-6 py-3 bg-[#0A0A0A] text-white font-medium" href="/book">Browse stays</a></p>
<div class="vz" data-testid="viz-board">
 <aside class="vz-glance"><h2>At a glance</h2><div class="vz-glance__grid"><figure class="vz-gauge" data-band="good"><svg viewBox="0 0 128 128"><circle r="52"></circle></svg><span class="vz-gauge__n"><b>82</b><small>of 100</small></span><figcaption>Walk score</figcaption></figure>
  <ul class="vz-stats vz-stats--glance"><li class="vz-stat"><span class="vz-stat__ico"><svg class="vz-ico"><path d="M1 1"></path></svg></span><span class="vz-stat__v"><b>2,731,571</b><small>people</small></span><span class="vz-stat__l">people (GeoNames)</span><span class="vz-meter"><span style="--w:60%"></span></span></li>
  <li class="vz-stat"><span class="vz-stat__v"><b>12</b></span><span class="vz-stat__l">neighbourhoods</span></li><li class="vz-stat"><span class="vz-stat__v"><b>4</b></span><span class="vz-stat__l">airports</span></li></ul></div></aside>
 <div class="vz-board">
  <section class="vz-card vz-card--wide" data-viz-section="table"><header class="vz-card__head"><span class="vz-card__ico"><svg class="vz-ico"></svg></span><h2><span class="vz-card__pre">Price<span class="vz-vh">: </span></span><span>by season</span></h2></header>
   <div class="vz-table"><table><thead><tr><th scope="col">Season</th><th scope="col">Nightly</th></tr></thead><tbody><tr><th scope="row">Summer</th><td data-label="Nightly">$210</td></tr><tr><th scope="row">Winter</th><td>$150</td></tr></tbody></table></div>
   <p class="vz-card__lead">Prices move with the season.</p></section>
  <section class="vz-card" data-viz-section="s1"><header class="vz-card__head"><h2><span>Nearby airports</span></h2></header>
   <figure class="vz-bars"><figcaption>Distance away</figcaption><ul><li><span class="vz-bars__label">Pearson</span><span class="vz-bars__track"><span class="vz-bars__fill" style="--w:80%"></span></span><span class="vz-bars__value">27 km</span></li><li><span class="vz-bars__label">Billy Bishop</span><span class="vz-bars__track"><span class="vz-bars__fill" style="--w:10%"></span></span><span class="vz-bars__value">3 km</span></li></ul></figure>
   <p class="vz-card__lead">Two airports serve the city.</p><details class="vz-more"><summary>Read more</summary><div class="vz-more__body"><p>More text.</p></div></details></section>
  <section class="vz-card"><header class="vz-card__head"><h2><span>Around Toronto</span></h2></header><nav aria-label="Around"><ul class="vz-chips"><li><a href="/in/ontario/toronto/yorkville">Yorkville<svg class="vz-ico"></svg></a></li><li><a href="/in/ontario/toronto/the-annex">The Annex</a></li></ul></nav></section>
 </div></div>
<section class="vz-faq"><h2>Questions</h2><div class="vz-faq__list"><details><summary>Is it safe?</summary><p>Yes.</p></details><details><summary>Is parking free?</summary><p>Depends.</p></details></div></section>
</div></div>`;

test('SEO grid page: kit board becomes dial, stat tiles, table card, bar chart, chips and accordions', () => {
  const d = doc(KIT, '/in/ontario/toronto');
  assert.deepEqual(kinds(d), ['breadcrumb', 'hero', 'button', 'board', 'stats', 'board', 'board', 'board', 'heading', 'faq']);
  assert.deepEqual(d.sticky, { label: 'Browse stays', href: '/book' });
  const gauge = (d.blocks[3] as Extract<Block, { type: 'board' }>).board.gauge;
  assert.deepEqual(gauge, { value: 82, max: 100, label: 'Walk score' });
  const st = d.blocks[4] as Extract<Block, { type: 'stats' }>;
  assert.equal(st.items.length, 3); assert.deepEqual(st.items[0], { value: '2,731,571', unit: 'people', label: 'people (GeoNames)', meter: 0.6 });
  const t = (d.blocks[5] as Extract<Block, { type: 'board' }>).board;
  assert.equal(t.title, 'Price: by season'); assert.deepEqual(t.table, { head: ['Season', 'Nightly'], rows: [['Summer', '$210'], ['Winter', '$150']] }); assert.equal(t.wide, true);
  const c = (d.blocks[6] as Extract<Block, { type: 'board' }>).board;
  assert.deepEqual(c.chart?.bars.map((b) => [b.label, b.value, b.share]), [['Pearson', '27 km', 0.8], ['Billy Bishop', '3 km', 0.1]]);
  assert.deepEqual(c.paras, ['Two airports serve the city.', 'More text.']);
  const chips = (d.blocks[7] as Extract<Block, { type: 'board' }>).board.chips;
  assert.deepEqual(chips?.map((x) => x.href), ['/in/ontario/toronto/yorkville', '/in/ontario/toronto/the-annex']);
  assert.equal((d.blocks[9] as Extract<Block, { type: 'faq' }>).items.length, 2);
});

test('listing page: image hero with eyebrow, stats rows and a rich table never leak scripts', () => {
  const d = doc(`<img src="/_next/image?url=%2Fimg%2Fa.jpg&w=640&q=75" alt="Loft" width="800" height="500"><p class="text-sm uppercase tracking-widest">Toronto</p><h1>Sunny loft</h1><p>One bedroom.</p><script>x()</script><table><tr><th>Beds</th><th>Baths</th></tr><tr><td>1</td><td>1</td></tr></table>`, '/rentals/lofts/toronto');
  assert.deepEqual(kinds(d), ['hero', 'table']);
  assert.deepEqual(d.blocks[0], { type: 'hero', title: 'Sunny loft', sub: 'One bedroom.', image: 'https://boook.ca/img/a.jpg', eyebrow: 'Toronto' });
  const img = doc(`<img src="/a.jpg" alt="x" width="800" height="500">`, '/cars').blocks[0] as { ratio?: number };
  assert.equal(img.ratio, 1.6);
});
