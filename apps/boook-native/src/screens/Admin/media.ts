import { Linking } from 'react-native';
import { openOutside } from '../../links';

// Native pieces of two Admin flows. The native modules load on demand so a build without them says so in words.
export type PickedPdf = { uri: string; name: string; type: 'application/pdf'; size: number | null };
export const PDF_MAX = 20 * 1024 * 1024;
const NOT_HERE = 'Choosing a file is not available in this build of the app. Update BOOOK and try again.';

/** The phone's own file picker, PDFs only. The size is checked here too; the server checks it again and reads the type from the bytes. */
export async function pickPdf(): Promise<{ ok: true; file: PickedPdf | null } | { ok: false; error: string }> {
  try {
    const D = await import('expo-document-picker');
    const r = await D.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true, multiple: false });
    const a = r.canceled ? null : r.assets?.[0];
    if (!a) return { ok: true, file: null };
    if (typeof a.size === 'number' && a.size > PDF_MAX) return { ok: false, error: 'The PDF must be under 20 MB.' };
    return { ok: true, file: { uri: a.uri, name: 'document.pdf', type: 'application/pdf', size: a.size ?? null } };
  } catch { return { ok: false, error: NOT_HERE }; }
}
export function pdfForm(fields: Record<string, string>, f: { uri: string; name: string; type: string }): FormData {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) if (v) form.append(k, v);
  form.append('file', { uri: f.uri, name: f.name, type: f.type } as unknown as Blob);
  return form;
}

/**
 * Google's consent screen opens in the phone's own browser (never a page inside the app). The server's callback ends on
 * boook://admin-seo-connected?gsc=<word>; the app waits for that link, so no token ever reaches it.
 */
export async function connectGoogle(url: string, deepLink: string): Promise<'ok' | 'failed' | 'scope' | 'vault' | 'cancelled' | 'unavailable'> {
  return new Promise((resolve) => {
    const done = (v: Parameters<typeof resolve>[0]) => { sub.remove(); clearTimeout(timer); resolve(v); };
    const sub = Linking.addEventListener('url', ({ url: u }) => {
      if (!u.startsWith(deepLink)) return;
      const g = /[?&]gsc=([a-z]+)/.exec(u)?.[1];
      done(g === 'ok' || g === 'scope' || g === 'vault' ? g : 'failed');
    });
    const timer = setTimeout(() => done('cancelled'), 10 * 60 * 1000);
    Linking.openURL(url).catch(() => done('unavailable'));
  });
}
/** Opens a short signed link (an investor PDF or deck) in the phone's own viewer. */
export async function openSigned(url: string): Promise<boolean> {
  return openOutside(url);
}
