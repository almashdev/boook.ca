import { Share } from 'react-native';

// Files handed to the phone's own share sheet or viewer. The native modules load on demand so a build without them says so in
// words instead of crashing.
/** Saves base64 data to a file and opens the phone's share sheet (save, print, send). */
export async function shareFile(name: string, b64: string, mime: string): Promise<string | null> {
  try {
    const FS = await import('expo-file-system/legacy'), Sharing = await import('expo-sharing');
    const uri = `${FS.cacheDirectory}${name.replace(/[^\w.-]/g, '-')}`;
    await FS.writeAsStringAsync(uri, b64, { encoding: FS.EncodingType.Base64 });
    if (!(await Sharing.isAvailableAsync())) return 'This phone cannot open the share sheet for files.';
    await Sharing.shareAsync(uri, { mimeType: mime, dialogTitle: name });
    return null;
  } catch { return 'The file could not be opened on this phone. Update BOOOK and try again.'; }
}
/** Fetches a PDF with the person's own sign-in and opens it in the share sheet. */
export async function openPdf(name: string, from: { uri: string; headers?: Record<string, string> }): Promise<string | null> {
  try {
    const FS = await import('expo-file-system/legacy'), Sharing = await import('expo-sharing');
    const r = await FS.downloadAsync(from.uri, `${FS.cacheDirectory}${name.replace(/[^\w.-]/g, '-')}.pdf`, { headers: from.headers });
    if (r.status !== 200) return 'The file could not be opened. Check your signal and try again.';
    if (!(await Sharing.isAvailableAsync())) return 'This phone cannot open the share sheet for files.';
    await Sharing.shareAsync(r.uri, { mimeType: 'application/pdf', dialogTitle: name });
    return null;
  } catch { return 'The file could not be opened on this phone. Update BOOOK and try again.'; }
}
/** Shares text (an account export, a statement) through the share sheet. */
export async function shareText(title: string, message: string): Promise<void> { await Share.share({ title, message }); }
