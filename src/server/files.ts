import 'server-only';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { idPhotoProblem, imageSniff, isPdf, type SharpLike } from '@almash/kit/security';
import { putChecked, s3Store, safeKey, type Store } from '@almash/kit/storage';
import { rpc } from '@/lib/db/repo';
import { env, isProduction } from './env';
import { plainJpeg } from './photo-edit-image';

// Stored files (turnover photos, guest ID). On the server: the storage service of the slim Supabase set over its S3
// API (STORAGE_ENDPOINT, STORAGE_BUCKET, STORAGE_ACCESS_KEY_ID, STORAGE_SECRET_ACCESS_KEY), else the folder LOCAL_FILES_DIR
// (the live site: /data/files, a folder of the server that releases keep and the nightly backup takes). With neither, a
// temporary folder stands in outside production, and in production uploads are off (never a guess).
// Files are private: they are read back only through /api/files/[id] after the database allows it.
class DiskStore implements Store {
  constructor(private root: string) {}
  private path(k: string) { return join(this.root, safeKey(k)); }
  async put(k: string, body: Uint8Array, contentType: string) { const p = this.path(k); await mkdir(dirname(p), { recursive: true }); await writeFile(p, body); await writeFile(`${p}.type`, contentType); }
  async get(k: string) { try { return { body: new Uint8Array(await readFile(this.path(k))), contentType: await readFile(`${this.path(k)}.type`, 'utf8') }; } catch { return null; } }
  async delete(k: string) { await rm(this.path(k), { force: true }); await rm(`${this.path(k)}.type`, { force: true }); }
}

let store: Store | null | undefined;
export function fileStore(): Store | null {
  if (store !== undefined) return store;
  const endpoint = env('STORAGE_ENDPOINT'), bucket = env('STORAGE_BUCKET'), accessKeyId = env('STORAGE_ACCESS_KEY_ID'), secretAccessKey = env('STORAGE_SECRET_ACCESS_KEY');
  if (endpoint && bucket && accessKeyId && secretAccessKey) store = s3Store({ endpoint, bucket, accessKeyId, secretAccessKey, region: env('STORAGE_REGION') });
  else { const dir = env('LOCAL_FILES_DIR') ?? (isProduction() ? null : join(tmpdir(), 'boook-files')); store = dir ? new DiskStore(dir) : null; }
  return store;
}

export const MAX_UPLOAD_BYTES = 12_000_000;
export class UploadProblem extends Error {}
/** Not now, but later it can go through: a queue on the device tries again by itself, a plain form shows the words. */
export class UploadLater extends UploadProblem {}
export interface Saved { key: string; content_type: string; bytes: number }

/** Uploads one customer account may send an hour (security audit: a signed-in account cannot fill the store). */
export const CUSTOMER_UPLOADS_PER_HOUR = 60;
/**
 * One uploaded file: size cap, type read from the bytes (JPG or PNG, and PDF where allowed), key made here. A customer's
 * upload names the customer (`forPublic`: made again as a plain JPG of at most 2400 pixels, so the place and phone that a camera
 * writes into the file never go public), and counts against their hourly limit on the shared limiter (fails closed).
 * `name`: the file's own name when the device sent a key with it (uploads.ts), so a second try writes over the first.
 */
export async function saveUpload(file: File, prefix: string, allowPdf = false, customerId?: string, forPublic = false, name: string = randomUUID()): Promise<Saved> {
  const s = fileStore();
  if (!s) throw new UploadLater('Uploads are not switched on yet. Please try again later.');
  if (customerId && !(await rpc<boolean>('rate_check', { p_key: `upload:${customerId}`, p_max: CUSTOMER_UPLOADS_PER_HOUR, p_window: '1 hour' }).catch(() => false)))
    throw new UploadLater('That is a lot of uploads in a short time. Please wait an hour and try again.');
  if (file.size === 0) throw new UploadProblem('The file is empty.');
  if (file.size > MAX_UPLOAD_BYTES) throw new UploadProblem('That file is too large. Use one under 12 MB.');
  let body = new Uint8Array(await file.arrayBuffer());
  const img = imageSniff(body);
  if (forPublic && (img.jpg || img.png)) {
    const sharp = (await import('sharp')).default;
    try { body = await plainJpeg(sharp, body); } catch { throw new UploadProblem('That photo could not be read. Try another one.'); }
  }
  const type = forPublic && (img.jpg || img.png) ? 'image/jpeg' : img.jpg ? 'image/jpeg' : img.png ? 'image/png' : allowPdf && isPdf(body) ? 'application/pdf' : null;
  if (!type) throw new UploadProblem(allowPdf ? 'Use a photo (JPG or PNG) or a PDF.' : 'Use a photo (JPG or PNG).');
  // a photo ID nobody can read is asked for again at once, with the reason; the next one goes to the team
  const why = customerId && type !== 'application/pdf' && prefix.startsWith('guest-id/') ? await idPhotoProblem((await import('sharp')).default as unknown as SharpLike, body, `${customerId} ${prefix}`, 'photo') : null;
  if (why) throw new UploadProblem(why);
  const key = safeKey(`${prefix}/${name}.${type === 'image/png' ? 'png' : type === 'application/pdf' ? 'pdf' : 'jpg'}`);
  const r = await putChecked(s, key, body, type);
  if (!r.ok) throw new UploadProblem(r.message);
  return { key, content_type: type, bytes: body.length };
}

export async function removeFiles(keys: string[]): Promise<void> {
  const s = fileStore();
  if (!s) return;
  for (const k of keys) await s.delete(k).catch(() => console.error('a stored file could not be deleted; it is tried again by the purge'));
}
