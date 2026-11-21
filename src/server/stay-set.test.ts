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
