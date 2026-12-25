import { Share } from 'react-native';

// Photos from the camera or the library, and files handed to the phone's own share sheet or viewer. The native modules
// load on demand so a build without them says so in words instead of crashing.
export type Picked = { uri: string; name: string; type: string };
const NOT_HERE = 'Photos are not available in this build of the app. Update BOOOK and try again.';

export async function pickPhotos(o: { camera?: boolean; many?: boolean } = {}): Promise<{ ok: true; files: Picked[] } | { ok: false; error: string }> {
  try {
    const P = await import('expo-image-picker');
    if (o.camera) {
      const perm = await P.requestCameraPermissionsAsync();
      if (!perm.granted) return { ok: false, error: 'Allow the camera in your phone settings to take a photo, or choose one from your library.' };
    }
    const r = o.camera ? await P.launchCameraAsync({ quality: 0.8 }) : await P.launchImageLibraryAsync({ allowsMultipleSelection: !!o.many, quality: 0.8, selectionLimit: o.many ? 20 : 1 });
    if (r.canceled || !r.assets) return { ok: true, files: [] };
    return { ok: true, files: r.assets.map((a, i) => ({ uri: a.uri, name: a.fileName ?? `photo-${i + 1}.jpg`, type: a.mimeType ?? 'image/jpeg' })) };
  } catch { return { ok: false, error: NOT_HERE }; }
}
/** A form field for a picked file: React Native's FormData reads { uri, name, type }. */
export function addFile(form: FormData, key: string, f: Picked): void { form.append(key, { uri: f.uri, name: f.name, type: f.type } as unknown as Blob); }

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
/** Shares text (an account export, a statement) through the share sheet. */
export async function shareText(title: string, message: string): Promise<void> { await Share.share({ title, message }); }
