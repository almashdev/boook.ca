// The store app's icon, splash and store graphics, drawn from BOOOK's brand: the wordmark's letter B with the gold O
// on black, and the full wordmark BOOOK (third O in gold) on the Play Store feature graphic. Rendered with rsvg-convert
// (librsvg) and the Inter Display font, so no browser is needed.
//
//   node scripts/gen-assets.mjs        writes assets/ (the inputs of `npx capacitor-assets generate`, which makes every
//                                      iOS and Android size once the native projects exist) and the Play Store graphics
//
// Outputs: assets/icon-only.png (1024, iOS), assets/icon-foreground.png and icon-background.png (1024, Android adaptive),
// assets/splash.png and splash-dark.png (2732), assets/notification/drawable-*/ic_stat_boook.png (Android status bar,
// white on transparent), store/android/play-icon-512.png and store/android/feature-graphic.png (1024 x 500).
// ported from carmacars apps/carmacars/scripts/gen-assets.mjs (which drew the CarmaCars mark with a browser).
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const APP = new URL('../', import.meta.url).pathname;
const BLACK = '#0A0A0A', GOLD = '#C9A84C', FONT = "'Inter Display', Inter, 'Helvetica Neue', Arial, sans-serif";
// the mark: a bold B, a gold ring (the O) under it. `pad` is the margin in percent on each side.
const mark = (size, pad, { bg = BLACK, mono = false } = {}) => { const s = (100 - 2 * pad) / 100; return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
  ${bg ? `<rect width="100" height="100" fill="${bg}"/>` : ''}
  <g transform="translate(${pad} ${pad}) scale(${s})">
    <text x="50" y="62" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="62" fill="#FFFFFF">B</text>
    <rect x="30" y="74" width="40" height="6" fill="${mono ? '#FFFFFF' : GOLD}"/>
  </g></svg>`; };
const feature = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="500" viewBox="0 0 1024 500">
  <rect width="1024" height="500" fill="${BLACK}"/>
  <text x="512" y="250" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="120" letter-spacing="28" fill="#FFFFFF">BOO<tspan fill="${GOLD}">O</tspan>K</text>
  <text x="512" y="340" text-anchor="middle" font-family="${FONT}" font-weight="600" font-size="34" fill="#A3A3A3">Stays and experiences in Toronto</text></svg>`;

const out = [
  ['assets/icon-only.png', mark(1024, 8), true],
  ['assets/icon-foreground.png', mark(1024, 20, { bg: null })],
  ['assets/icon-background.png', `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024" fill="${BLACK}"/></svg>`, true],
  ['assets/splash.png', mark(2732, 38), true],
  ['assets/splash-dark.png', mark(2732, 38), true],
  ...[['mdpi', 24], ['hdpi', 36], ['xhdpi', 48], ['xxhdpi', 72], ['xxxhdpi', 96]].map(([d, px]) => [`assets/notification/drawable-${d}/ic_stat_boook.png`, mark(px, 0, { bg: null, mono: true })]),
  ['store/android/play-icon-512.png', mark(512, 8), true],
  ['store/android/feature-graphic.png', feature, true]
];
const tmp = join(tmpdir(), `boook-assets-${process.pid}.svg`);
for (const [file, svg, opaque] of out) {
  mkdirSync(join(APP, file.replace(/[^/]+$/, '')), { recursive: true });
  writeFileSync(tmp, svg);
  // an opaque file gets a solid background and no alpha channel (Apple refuses an icon with one)
  execFileSync('rsvg-convert', [...(opaque ? ['-b', BLACK] : []), '-o', join(APP, file), tmp]);
  if (opaque) execFileSync('convert', [join(APP, file), '-background', BLACK, '-alpha', 'remove', '-alpha', 'off', '-strip', join(APP, file)]);
}
rmSync(tmp, { force: true });
console.log('wrote', out.map((o) => o[0]).join(', '));
