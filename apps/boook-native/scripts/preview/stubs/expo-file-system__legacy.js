// The phone's files, held in the page: the photo queue copies, keeps and sends real bytes, as it does on a phone.
const files = (window.__fs ??= new Map());
const DATA = (uri) => String(uri).startsWith('data:');
const read = (uri) => (DATA(uri) ? uri : files.get(uri));
export const cacheDirectory = 'file:///cache/', documentDirectory = 'file:///docs/', EncodingType = { Base64: 'base64', UTF8: 'utf8' };
export const FileSystemSessionType = { BACKGROUND: 0, FOREGROUND: 1 }, FileSystemUploadType = { BINARY_CONTENT: 0, MULTIPART: 1 };
export const writeAsStringAsync = async (u, d) => { files.set(u, d); (window.__files ??= []).push([u, d.length]); };
export const readAsStringAsync = async (u) => { const x = read(u); if (x === undefined) throw new Error('no such file'); return x; };
export const downloadAsync = async (_u, to) => ({ status: 200, uri: to });
export const makeDirectoryAsync = async () => {};
export const readDirectoryAsync = async (d) => [...files.keys()].filter((k) => k.startsWith(d)).map((k) => k.slice(d.length));
export const copyAsync = async ({ from, to }) => { const x = read(from); if (x === undefined) throw new Error('no such file'); files.set(to, x); };
export const deleteAsync = async (u) => { for (const k of [...files.keys()]) if (k === u || (u.endsWith('/') && k.startsWith(u))) files.delete(k); };
export const getInfoAsync = async (u) => { const x = read(u); return x === undefined ? { exists: false } : { exists: true, uri: u, size: x.length }; };
export const createUploadTask = (url, uri, o, onProgress) => ({
  cancelAsync: async () => {},
  uploadAsync: async () => {
    const blob = await (await fetch(read(uri))).blob();
    let body = blob;
    if (o.uploadType === FileSystemUploadType.MULTIPART) { body = new FormData(); for (const [k, v] of Object.entries(o.parameters ?? {})) body.append(k, v); body.append(o.fieldName, blob, 'photo.jpg'); }
    onProgress?.({ totalBytesSent: blob.size, totalBytesExpectedToSend: blob.size });
    const r = await fetch(url, { method: o.httpMethod, headers: o.headers, body });
    return { status: r.status, body: await r.text(), headers: {} };
  }
});
