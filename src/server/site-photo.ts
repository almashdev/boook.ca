import 'server-only';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { photoCache } from '@almash/kit/supply/photo-cache';
import { rpc } from '@/lib/db/repo';
import { origin } from './env';

async function resize(body: Uint8Array, width: number): Promise<Uint8Array | null> {
  const { default: sharp } = await import('sharp');
  // ordinary photo formats only: a stranger's file never reaches the other decoders
  if (!['jpeg', 'png', 'webp', 'gif', 'heif'].includes((await sharp(body, { limitInputPixels: 50_000_000 }).metadata()).format ?? '')) return null;
  return sharp(body, { limitInputPixels: 50_000_000 }).rotate().resize({ width, height: width, fit: 'inside', withoutEnlargement: true }).flatten({ background: '#fff' }).jpeg({ quality: 76, mozjpeg: true }).toBuffer();
}

let cache: ReturnType<typeof photoCache> | null = null;
/** The server's folder for copies stays after a release and is not in the nightly backup; a computer without it uses temporary space. */
const KEEP = '/data/copies';
/** A business's website photo, read once and kept (400 MB at most). */
export function sitePhoto(url: string, width: number): Promise<Uint8Array | null> {
  cache ??= photoCache({ dir: join(existsSync(KEEP) ? KEEP : tmpdir(), 'site-photos'), userAgent: `BOOOK photo reader (+${origin()}/contact)`, referer: `${origin()}/`, resize,
    // an address that stays bad is forgotten (0258)
    onAnswer: (u, answer) => { void rpc('supply_photo_said', { p_url: u, p_answer: answer }).catch(() => {}); } });
  return cache(url, width);
}
