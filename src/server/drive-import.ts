import 'server-only';
import { randomUUID } from 'node:crypto';
import { putChecked, safeKey } from '@almash/kit/storage';
import { imageSniff } from '@almash/kit/security';
import { rpc } from '@/lib/db/repo';
import { DriveProblem, googleDrive, type Drive } from '@/integrations/drive';
import { env } from './env';
import { fileStore } from './files';
import { queueMail } from './mail';

// The minute tick takes one queued Drive import, lists the folder's photos and stores each one checked by its bytes,
// in name order, up to the limit in Settings. The person who started it is emailed the outcome.
export async function runDriveImport(drive: Drive | null = env('GOOGLE_API_KEY') ? googleDrive(env('GOOGLE_API_KEY')!) : null): Promise<void> {
  const job = await rpc<{ id: string; listing_id: string; folder_id: string; max: number; have: number } | null>('drive_import_take');
  if (!job) return;
  let found = 0, skipped = 0, error: string | null = null;
  const store = fileStore();
  try {
    if (!drive) throw new DriveProblem('The Drive import needs the Google API key. It is on the owner steps list.');
    if (!store) throw new DriveProblem('Uploads are not switched on yet.');
    const files = await drive.list(job.folder_id, Math.max(0, job.max - job.have));
    found = files.length;
    if (!found) throw new DriveProblem('No JPG or PNG photos were found in that folder.');
    for (const f of files) {
      const body = await drive.get(f.id).catch(() => null);
      const img = body ? imageSniff(body) : null;
      const type = img?.jpg ? 'image/jpeg' : img?.png ? 'image/png' : null;
      if (!body || !type) { skipped += 1; continue; }
      const key = safeKey(`listings/${job.listing_id}/${randomUUID()}.${type === 'image/png' ? 'png' : 'jpg'}`);
      const put = await putChecked(store, key, body, type);
      if (!put.ok) { skipped += 1; continue; }
      await rpc('drive_import_photo', { p: { id: job.id, key, content_type: type, bytes: body.length } });
    }
  } catch (e) {
    error = e instanceof DriveProblem ? e.message : 'The import stopped on our side. Try again.';
    if (!(e instanceof DriveProblem)) console.error('drive import failed', job.id);
  }
  const end = await rpc<{ email: string | null; listing: string; imported: number; status: string; error: string | null; listing_id: string } | null>('drive_import_end', { p: { id: job.id, found, skipped, error } });
  if (end?.email) await queueMail(end.email, 'staff_note', { title: end.status === 'done' ? `Drive import done: ${end.listing}` : `Drive import failed: ${end.listing}`,
    line: end.status === 'done' ? `${end.imported} photos were added${skipped ? `, ${skipped} skipped` : ''}. Check the order and the cover.` : end.error ?? 'The import did not finish.', url: `/staff/owners/listing/${end.listing_id}` }, `drive:${job.id}`);
}
