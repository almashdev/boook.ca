import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanPath, htmlToDoc, resolveHref, resolveImage } from './blocks.ts';

const O = 'https://boook.ca';
const doc = (h: string, p = '/about') => htmlToDoc(h, p, O);

test('cleanPath allows content paths only and refuses tricks', () => {
  assert.equal(cleanPath('/about/'), '/about');
  assert.equal(cleanPath('/'), '/');
  assert.equal(cleanPath('/in/toronto?x=1#y'), '/in/toronto');
  for (const bad of ['//evil.com', 'https://evil.com/about', '/admin', '/api/m/v1/me', '/account', '/about/../admin', '/about\\x', '/%2e%2e/admin', '/partners/portal/1/2', 'about', 5, null, '/a'.repeat(120)]) assert.equal(cleanPath(bad), null, String(bad));
});
test('scripts, styles, forms, header, footer and hidden parts are dropped', () => {
  const d = doc('<html><body><header><p>MENU</p></header><main><script>alert(1)</script><style>p{}</style><p>Hi <b>there</b></p><form><p>FORM</p></form><div aria-hidden="true"><p>HID</p></div></main><footer><p>FOOT</p></footer></body></html>');
  assert.deepEqual(d.blocks, [{ type: 'paragraph', runs: [{ t: 'Hi ' }, { t: 'there', b: 1 }] }]);
});
test('headings, lists, links and entities', () => {
  const d = doc('<main><h1>About BOOOK</h1><p>Lead text.</p><h2>For &amp; guests</h2><p>See <a href="/faq">the FAQ</a> or <a href="https://boook.ca/guide/">guide</a> or <a href="javascript:x()">bad</a>.</p><ul><li>One</li><li>Two <a href="mailto:a@example.test">mail</a></li></ul><ol><li>First</li></ol></main>');
  assert.equal(d.blocks[0]!.type, 'hero');
  assert.deepEqual(d.blocks[0], { type: 'hero', title: 'About BOOOK', sub: 'Lead text.' });
  assert.deepEqual(d.blocks[1], { type: 'heading', level: 2, text: 'For & guests' });
  const p = d.blocks[2] as { runs: Array<{ t: string; href?: string }> };
  assert.deepEqual(p.runs.filter((r) => r.href).map((r) => r.href), ['/faq', '/guide']);
  assert.equal(p.runs.map((r) => r.t).join(''), 'See the FAQ or guide or bad.');
  assert.equal((d.blocks[3] as { items: unknown[] }).items.length, 2);
  assert.equal((d.blocks[4] as { ordered: boolean }).ordered, true);
});
test('tables, faq (details) and images', () => {
  const d = doc('<main><img src="/_next/image?url=%2Fimg%2Fa.jpg&w=640&q=75" alt="A car"><table><thead><tr><th>Plan</th><th>Fee</th></tr></thead><tbody><tr><td>One</td><td>10%</td></tr></tbody></table><details><summary>Can I cancel?</summary><p>Yes, see <a href="/cancellation-policy">policy</a>.</p></details><details><summary>Deposit?</summary><p>Held.</p></details><img src="data:image/gif;base64,AAA"><img src="/x.svg"></main>');
  assert.deepEqual(d.blocks[0], { type: 'image', src: 'https://boook.ca/img/a.jpg', alt: 'A car' });
  assert.deepEqual(d.blocks[1], { type: 'table', head: ['Plan', 'Fee'], rows: [['One', '10%']] });
  const f = d.blocks[2] as { type: string; items: Array<{ q: string }> };
  assert.equal(f.type, 'faq'); assert.deepEqual(f.items.map((i) => i.q), ['Can I cancel?', 'Deposit?']);
  assert.equal(d.blocks.length, 3);
});
test('link cards, breadcrumb and call to action', () => {
  const d = doc('<main><nav aria-label="Breadcrumb"><a href="/">Home</a> / <span aria-current="page">About</span></nav><a href="/cars"><img src="/c.jpg" alt=""><h3>Cars</h3><p>Rent a car</p></a><a href="/boats"><h3>Boats</h3></a><h2>Start Earning</h2><p>For owners</p><p><a href="/owners">For Owners</a></p></main>');
  assert.deepEqual(d.blocks[0], { type: 'breadcrumb', items: [{ label: 'Home', href: '/' }, { label: 'About' }] });
  const c = d.blocks[1] as { type: string; cards: Array<{ title: string; href: string; image?: string }> };
  assert.equal(c.type, 'link-cards'); assert.equal(c.cards.length, 2); assert.equal(c.cards[0]!.image, 'https://boook.ca/c.jpg');
  assert.deepEqual(d.blocks[2], { type: 'cta', title: 'Start Earning', text: 'For owners', label: 'For Owners', href: '/owners' });
});
test('title, description and size caps', () => {
  const d = doc('<html><head><title>About | BOOOK</title><meta name="description" content="Words &amp; more"></head><main><p>x</p></main></html>');
  assert.equal(d.title, 'About'); assert.equal(d.description, 'Words & more');
  const big = doc(`<main>${'<p>Row.</p>'.repeat(1000)}</main>`);
  assert.equal(big.blocks.length, 400); assert.equal(big.truncated, true);
  assert.doesNotThrow(() => doc('<main><p>unclosed <a href="/x"><div><<>'.repeat(50)));
});
test('hrefs and images resolve against the own origin only', () => {
  assert.equal(resolveHref('../faq', '/in/toronto', O), '/faq');
  assert.equal(resolveHref('https://evil.example/x', '/', O), 'https://evil.example/x');
  assert.equal(resolveHref('http://evil.example/x', '/', O), null);
  assert.equal(resolveHref('/book?type=boat&where=ON', '/boats', O), '/book?type=boat&where=ON');
  assert.equal(resolveHref('/pick?kind=jet_ski', '/', O), '/pick/jet_ski');
  assert.equal(resolveHref('#top', '/', O), null);
  assert.equal(resolveImage('/a.png', O), 'https://boook.ca/a.png');
  assert.equal(resolveImage('javascript:1', O), null);
});
test('a row of buttons stays two buttons, and short lines under a title become a list', () => {
  const d = doc('<main><h1>Owners</h1><div><span>Listing help</span></div><div><span>Cleaning</span></div><div><span>Reviews</span></div><p><a class="px-6 py-3 bg-black" href="/book">Browse stays</a><a class="px-6 py-3 border" href="/contact">Send us your dates</a></p></main>');
  assert.deepEqual(d.blocks.map((b) => b.type), ['hero', 'list', 'button', 'button']);
  assert.equal((d.blocks[0] as { sub?: string }).sub, undefined);
});

test('business cards drawn with spans keep the name, the kind and the price on their own lines', () => {
  const card = (n: string, photo = '') => `<li><a href="/find/b/${n}" class="block h-full">${photo}<span class="grid gap-2"><span>${n}</span><span>Business · Toronto</span><span>From $90</span></span></a></li>`;
  for (const photo of ['', '<img src="/p.jpg" alt="A boat">']) {
    const d = doc(`<main><ul>${card('one', photo)}${card('two', photo)}</ul></main>`);
    assert.deepEqual(d.blocks, [{ type: 'link-cards', cards: ['one', 'two'].map((n) => ({ title: n, text: 'Business · Toronto\nFrom $90', href: `/find/b/${n}`, ...(photo ? { image: 'https://boook.ca/p.jpg' } : {}) })) }]);
  }
  const plainLinks = doc('<main><ul><li><a href="/a" class="block">Toronto condos</a></li><li><a href="/b" class="block">Ottawa condos</a></li></ul></main>');
  assert.equal(plainLinks.blocks[0]!.type, 'list');
});
test('the kinds to pick are cards, and words side by side never run together', () => {
  const d = doc('<main><section class="knd"><h2>Pick a kind.</h2><p class="knd-lead">Tell us the days.</p><ul><li><a href="/pick?kind=boat"><strong>Boat</strong><span>With a captain or not</span><span class="knd-price">From $99 an hour</span></a></li><li><div><strong>Jet ski</strong><span class="knd-price">Nothing available right now</span></div></li></ul></section></main>');
  assert.deepEqual(d.blocks.at(-1), { type: 'features', variant: 'card', cols: 2, tiles: true, items: [{ title: 'Boat', text: 'With a captain or not\nFrom $99 an hour', href: '/pick/boat' }, { title: 'Jet ski', text: 'Nothing available right now' }] });
  const t = doc('<main><p><b>Car</b><span>From $81 a day</span></p><p><span>BOO</span><span>O</span><span>K</span></p></main>');
  assert.deepEqual(t.blocks.map((b) => (b as { runs: Array<{ t: string }> }).runs.map((r) => r.t).join('')), ['Car From $81 a day', 'BOOOK']);
});
test('the words on an example picture stand under the name, never as the name', () => {
  const d = doc('<main><ul><li><a href="/find/b/dock" class="block"><span class="relative block"><img src="/e.jpg" alt=""><span data-note="true">Example picture</span></span><span class="grid"><span>Dock Boats</span><span>Boat rental</span></span></a></li></ul></main>');
  assert.deepEqual(d.blocks, [{ type: 'link-cards', cards: [{ title: 'Dock Boats', text: 'Boat rental\nExample picture', href: '/find/b/dock', image: 'https://boook.ca/e.jpg' }] }]);
});
test('sections that count their places are not steps, and keep the links to choose from', () => {
  const kind = (n: string, count: number) => `<section class="border"><h2>${n}</h2><p>From local companies.</p><ul class="grid"><li><a href="/find/${n}/on">Ontario</a> <span>${count}</span></li><li><a href="/find/${n}/bc">British Columbia</a> <span>9</span></li></ul></section>`;
  const d = doc(`<main><div class="grid">${kind('boats', 33)}${kind('stays', 5)}</div></main>`);
  assert.deepEqual(d.blocks.map((b) => b.type), ['heading', 'paragraph', 'list', 'heading', 'paragraph', 'list']);
  assert.ok(JSON.stringify(d.blocks).includes('/find/stays/bc'));
});

// a page the app opens from the site must be one the site hands out: "Answers before you book" stood in the app's menu and opened nothing (Jan 1, 2027)
test('every page the app draws from the site may be read', () => {
  const pages = JSON.parse(readFileSync(new URL('../../../apps/boook-native/parity.json', import.meta.url), 'utf8')) as Record<string, unknown>;
  const all = Object.entries({ ...pages, ...Object.values(pages).filter((v) => v && typeof v === 'object').reduce<Record<string, unknown>>((a, v) => ({ ...a, ...(v as object) }), {}) });
  const drawn = all.filter(([, v]) => v === 'PageScreen').map(([k]) => k.replace(/\[[^\]]*\]/g, 'x'));
  assert.ok(drawn.length > 30);
  assert.deepEqual(drawn.filter((p) => !cleanPath(p)), []);
});
