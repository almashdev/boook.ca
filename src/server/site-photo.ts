import 'server-only';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { photoCache } from '@almash/kit/supply/photo-cache';
import { origin } from './env';

async function resize(body: Uint8Array, width: number): Promise<Uint8Array | null> {
  const { default: sharp } = await import('sharp');
  // ordinary photo formats only: a stranger's file never reaches the other decoders
  if (!['jpeg', 'png', 'webp', 'gif', 'heif'].includes((await sharp(body, { limitInputPixels: 50_000_000 }).metadata()).format ?? '')) return null;
  return sharp(body, { limitInputPixels: 50_000_000 }).rotate().resize({ width, height: width, fit: 'inside', withoutEnlargement: true }).flatten({ background: '#fff' }).jpeg({ quality: 76, mozjpeg: true }).toBuffer();
}

let cache: ReturnType<typeof photoCache> | null = null;
/** A business's website photo, read once and kept in the container's temporary space (400 MB at most): it fills again by itself. */
export function sitePhoto(url: string, width: number): Promise<Uint8Array | null> {
  cache ??= photoCache({ dir: join(tmpdir(), 'site-photos'), userAgent: `BOOOK photo reader (+${origin()}/contact)`, referer: `${origin()}/`, resize });
  return cache(url, width);
}
