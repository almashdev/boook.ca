// The plain photo edits as a pure function (sharp is passed in), used by the edit and its unit test. No AI: the picture
// is only turned upright, turned, cut to the 4:3 shape of the site's cards, or has its light evened out.
import type { PhotoOp } from '../lib/photo-edit.ts';
type Sharp = typeof import('sharp').default;
export async function editImage(sharp: Sharp, body: Uint8Array, op: PhotoOp): Promise<Uint8Array> {
  // upright first (the camera's own turn flag), so the turn and the crop act on what the person sees
  const up = await sharp(body, { failOn: 'error', limitInputPixels: 50_000_000 }).rotate().resize(2400, 2400, { fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' }).png({ compressionLevel: 1 }).toBuffer({ resolveWithObject: true });
  let img = sharp(up.data);
  const { width: w, height: h } = up.info;
  if (op === 'left' || op === 'right') img = img.rotate(op === 'left' ? 270 : 90);
  else if (op === 'light') img = img.normalise({ lower: 1, upper: 99 }).modulate({ brightness: 1.05 });
  else {
    const at = op === 'crop_start' ? 0 : op === 'crop_end' ? 1 : 0.5;
    const width = Math.min(w, Math.round((h * 4) / 3)), height = Math.min(h, Math.round((w * 3) / 4));
    img = img.extract({ left: Math.floor((w - width) * at), top: Math.floor((h - height) * at), width, height });
  }
  return new Uint8Array(await img.jpeg({ quality: 90, mozjpeg: true }).toBuffer());
}
/** A visitor's photo for a public page: upright, a sensible size, and none of the camera's own data (place, time, phone). */
export async function plainJpeg(sharp: Sharp, body: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await sharp(body, { failOn: 'error', limitInputPixels: 80_000_000 }).rotate().resize(2400, 2400, { fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' }).jpeg({ quality: 86, mozjpeg: true }).toBuffer());
}
