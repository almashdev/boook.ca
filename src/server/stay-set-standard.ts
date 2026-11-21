// The listing photo standard as a pure function (sharp is passed in), used by the photo job and its unit test.
type Sharp = typeof import('sharp').default;
export async function standardise(sharp: Sharp, body: Uint8Array, width: number, height: number, quality: number): Promise<Uint8Array> {
  const out = await sharp(body, { failOn: 'error', limitInputPixels: 80_000_000 }).rotate()
    .resize(width, height, { fit: 'cover', position: 'attention', withoutEnlargement: false })
    .normalise({ lower: 1, upper: 99 }).modulate({ saturation: 1.05 }).sharpen({ sigma: 0.6 })
    .jpeg({ quality, mozjpeg: true, chromaSubsampling: '4:2:0' }).toBuffer();
  return new Uint8Array(out);
}
