// Google Drive photo import: list the images of a folder shared "anyone with the link" and download them. Real adapter:
// the Drive v3 API with an API key (no sign-in, public folders only). Fake: an in-memory folder for tests and local runs.
export interface DriveFile { id: string; name: string; mimeType: string; size: number }
export interface Drive { list(folderId: string, max: number): Promise<DriveFile[]>; get(fileId: string): Promise<Uint8Array> }
export class DriveProblem extends Error {}

const IMAGE = /^image\/(jpeg|png)$/;
export const MAX_FILE_BYTES = 12_000_000;
/** Keep JPG and PNG under the size cap, sorted by name (photographers number their files), at most `max`. */
export const pick = (files: DriveFile[], max: number): DriveFile[] =>
  files.filter((f) => IMAGE.test(f.mimeType) && f.size > 0 && f.size <= MAX_FILE_BYTES).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true })).slice(0, Math.max(0, max));

export function googleDrive(key: string, get: typeof fetch = fetch): Drive {
  const api = 'https://www.googleapis.com/drive/v3/files';
  return {
    async list(folderId, max) {
      if (!/^[A-Za-z0-9_-]{10,100}$/.test(folderId)) throw new DriveProblem('That is not a Drive folder link.');
      const q = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
      const r = await get(`${api}?q=${q}&fields=files(id,name,mimeType,size)&pageSize=200&key=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(15_000) });
      if (r.status === 404 || r.status === 403) throw new DriveProblem('The folder is not shared. Set it to "Anyone with the link can view" and try again.');
      if (!r.ok) throw new DriveProblem(`Google Drive answered ${r.status}. Try again later.`);
      const d = (await r.json()) as { files?: Array<{ id: string; name: string; mimeType: string; size?: string }> };
      return pick((d.files ?? []).map((f) => ({ id: f.id, name: f.name, mimeType: f.mimeType, size: Number(f.size ?? 0) })), max);
    },
    async get(fileId) {
      if (!/^[A-Za-z0-9_-]{10,100}$/.test(fileId)) throw new DriveProblem('Bad file id.');
      const r = await get(`${api}/${fileId}?alt=media&key=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(30_000) });
      if (!r.ok) throw new DriveProblem(`A photo could not be downloaded (${r.status}).`);
      const len = Number(r.headers.get('content-length') ?? 0);
      if (len > MAX_FILE_BYTES) throw new DriveProblem('A photo is over 12 MB.');
      return new Uint8Array(await r.arrayBuffer());
    }
  };
}

export function fakeDrive(folders: Record<string, Array<DriveFile & { body: Uint8Array }>>): Drive {
  return {
    async list(folderId, max) { const f = folders[folderId]; if (!f) throw new DriveProblem('The folder is not shared. Set it to "Anyone with the link can view" and try again.'); return pick(f, max); },
    async get(fileId) { for (const f of Object.values(folders).flat()) if (f.id === fileId) return f.body; throw new DriveProblem('A photo could not be downloaded (404).'); }
  };
}
