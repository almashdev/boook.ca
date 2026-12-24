import 'server-only';
import { randomUUID } from 'node:crypto';
import { putChecked, safeKey } from '@almash/kit/storage';
import type { PhotoOp } from '@/lib/photo-edit';
import { DbRefusal } from '@/lib/db/postgrest';
import { rpc } from '@/lib/db/repo';
import { fileStore, removeFiles, UploadProblem } from './files';
import { editImage } from './photo-edit-image';

// One picture at a time: decoding a large photo takes much of the container's memory.
let last: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const mine = last.then(work, work);
  last = mine.catch(() => undefined);
  return mine;
}

/**
 * One edit of a property photo. `source` and `save` are the database calls of whoever is editing (owner or staff): the
 * database checks the permission in both. The result is a new file; the uploaded one stays.
 */
export async function editListingPhoto(listingId: string, op: PhotoOp, source: () => Promise<{ key: string }>, save: (from: string, key: string) => Promise<{ removed_key: string | null }>): Promise<void> {
  const { key: from } = await source();
  if (!(await rpc<boolean>('rate_check', { p_key: `photo-edit:${listingId}`, p_max: 120, p_window: '1 hour' }).catch(() => false)))
    throw new UploadProblem('That is a lot of edits in a short time. Please wait an hour and try again.');
  const store = fileStore();
  if (!store) throw new UploadProblem('That photo could not be read. Please try again.');
  const sharp = (await import('sharp')).default;
  const out = await inTurn(async () => {
    const src = await store.get(from);
    if (!src) throw new UploadProblem('That photo could not be read. Please try again.');
    return editImage(sharp, src.body, op).catch(() => { throw new UploadProblem('That photo could not be edited.'); });
  });
  const key = safeKey(`listings/${listingId}/edit-${randomUUID()}.jpg`);
  const put = await putChecked(store, key, out, 'image/jpeg');
  if (!put.ok) throw new UploadProblem(put.message);
  let old: string | null;
  try { old = (await save(from, key)).removed_key; }
  // only a refusal proves that nothing points to the new file; after a lost answer it may be the photo that is shown
  catch (e) { if (e instanceof DbRefusal && e.shown) await removeFiles([key]); throw e; }
  if (old) await removeFiles([old]);
}
