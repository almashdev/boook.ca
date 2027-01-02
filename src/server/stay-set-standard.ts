// The listing photo standard as a pure function (sharp is passed in), used by the photo job and its unit test.
type Sharp = typeof import('sharp').default;
export async function standardise(sharp: Sharp, body: Uint8Array, width: number, height: number, quality: number): Promise<Uint8Array> {
  const out = await sharp(body, { failOn: 'error', limitInputPixels: 80_000_000 }).rotate()
    .resize(width, height, { fit: 'cover', position: 'attention', withoutEnlargement: false })
    .normalise({ lower: 1, upper: 99 }).modulate({ saturation: 1.05 }).sharpen({ sigma: 0.6 })
    .jpeg({ quality, mozjpeg: true, chromaSubsampling: '4:2:0' }).toBuffer();
  return new Uint8Array(out);
}

const part = (v: number, most: number) => Math.max(0, Math.min(1, v)) * most;
/** How well a photo works as the cover, 0 to 100: a lying shape (30), its size (20), sharpness (20), light (15) and contrast (15).
 *  Measured on the picture alone. It does not know what is on it: a person can always choose another one. */
export async function coverScore(sharp: Sharp, body: Uint8Array): Promise<number> {
  const open = () => sharp(body, { failOn: 'error', limitInputPixels: 80_000_000 });
  const m = await open().metadata(), turned = (m.orientation ?? 1) >= 5, w = (turned ? m.height : m.width) ?? 1, h = (turned ? m.width : m.height) ?? 1;
  const small = await open().resize(640, 640, { fit: 'inside', withoutEnlargement: true }).greyscale().toColourspace('b-w').png().toBuffer();
  const s = await sharp(small).stats(), g = s.channels[0]!;
  const score = part(1 - Math.abs(Math.log(w / h / 1.4)) / Math.log(2), 30) + part(Math.min(w / 1600, h / 1200), 20) + part(s.sharpness / 8, 20)
    + part(1 - Math.max(0, Math.abs(g.mean - 135) - 35) / 75, 15) + part(g.stdev / 55, 15);
  return Math.round(score * 10) / 10;
}
