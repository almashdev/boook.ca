import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';

// The photo standard in isolation (the job's sharp pipeline): any input becomes a 4:3 JPEG of the set size, with no
// location data. Imported straight from the pipeline function to keep 'server-only' out of the test.
test('a photo is brought to the standard size, 4:3, as JPEG with no metadata', async () => {
  const { standardise } = await import('./stay-set-standard.ts');
  const src = await sharp({ create: { width: 3000, height: 1000, channels: 3, background: { r: 120, g: 90, b: 60 } } }).withMetadata({ exif: { IFD0: { Copyright: 'x' } } }).png().toBuffer();
  const out = await standardise(sharp, new Uint8Array(src), 1600, 1200, 82);
  const m = await sharp(out).metadata();
  assert.equal(m.format, 'jpeg'); assert.equal(m.width, 1600); assert.equal(m.height, 1200); assert.equal(m.exif, undefined);
});

test('the cover score likes a large, lying, sharp and bright photo, and is the same each time', async () => {
  const { coverScore } = await import('./stay-set-standard.ts');
  // a made-up room: light and dark tiles, so there is something to be sharp about
  const room = (w: number, h: number, light = 1) => { const px = Buffer.alloc(w * h * 3); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.fill(((Math.floor(x / 40) + Math.floor(y / 40)) % 2 ? 190 : 80) * light, (y * w + x) * 3, (y * w + x) * 3 + 3); return sharp(px, { raw: { width: w, height: h, channels: 3 } }); };
  const score = async (s: ReturnType<typeof room>) => coverScore(sharp, new Uint8Array(await s.jpeg().toBuffer()));
  const good = await score(room(2000, 1500));
  assert.ok(good > 80 && good <= 100, `a good one: ${good}`);
  assert.equal(await score(room(2000, 1500)), good);
  for (const [why, other] of [['standing', room(1500, 2000)], ['small', room(640, 480)], ['dark', room(2000, 1500, 0.15)], ['blurred', room(2000, 1500).blur(30)]] as const) {
    const n = await score(other);
    assert.ok(n >= 0 && n < good - 5, `${why}: ${n}, good: ${good}`);
  }
});
