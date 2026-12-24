import assert from 'node:assert/strict';
import test from 'node:test';
import { editImage, plainJpeg } from './photo-edit-image.ts';

test('photo edits: turn, crop to 4:3 by position, brighten, and the source is not changed', async () => {
  const sharp = (await import('sharp')).default;
  // 1600 x 600: the left half red, the right half blue
  const src = new Uint8Array(await sharp({ create: { width: 1600, height: 600, channels: 3, background: '#c00000' } })
    .composite([{ input: { create: { width: 800, height: 600, channels: 3, background: '#0000c0' } }, left: 800, top: 0 }]).png().toBuffer());
  const before = Buffer.from(src).toString('base64');
  const size = async (b: Uint8Array) => { const m = await sharp(b).metadata(); return [m.width, m.height, m.format]; };
  const red = async (b: Uint8Array) => (await sharp(b).raw().toBuffer())[0]! > 120;
  assert.deepEqual(await size(await editImage(sharp, src, 'left')), [600, 1600, 'jpeg']);
  assert.deepEqual(await size(await editImage(sharp, src, 'right')), [600, 1600, 'jpeg']);
  const start = await editImage(sharp, src, 'crop_start'), end = await editImage(sharp, src, 'crop_end');
  assert.deepEqual(await size(start), [800, 600, 'jpeg']);
  assert.deepEqual(await size(await editImage(sharp, src, 'crop_centre')), [800, 600, 'jpeg']);
  assert.equal(await red(start), true);
  assert.equal(await red(end), false);
  assert.deepEqual(await size(await editImage(sharp, src, 'light')), [1600, 600, 'jpeg']);
  assert.equal(Buffer.from(src).toString('base64'), before);
});

test('a photo for a public page loses the camera data and stands upright', async () => {
  const sharp = (await import('sharp')).default;
  const src = new Uint8Array(await sharp({ create: { width: 3000, height: 1000, channels: 3, background: '#208020' } })
    .withExif({ IFD0: { Make: 'Phone' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '45/1 20/1 0/1' } }).withMetadata({ orientation: 6 }).jpeg().toBuffer());
  assert.ok((await sharp(src).metadata()).exif);
  const m = await sharp(await plainJpeg(sharp, src)).metadata();
  assert.equal(m.exif, undefined);
  assert.deepEqual([m.width, m.height, m.format], [800, 2400, 'jpeg']);
});
