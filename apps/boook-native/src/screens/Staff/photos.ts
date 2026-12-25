// Camera and library for the one photo of a claim's document; every other photo goes through src/uploads.ts. expo-image-picker is an optional dependency: until it is added to package.json
// (and the camera text to app.json) the pick answers null and the screen says so in words.
declare const require: (name: string) => unknown;
type Picked = { uri: string; name: string; type: string };
type Picker = { launchCameraAsync(o: object): Promise<{ canceled: boolean; assets?: Array<{ uri: string; fileName?: string | null; mimeType?: string | null }> }>; launchImageLibraryAsync(o: object): Promise<{ canceled: boolean; assets?: Array<{ uri: string; fileName?: string | null; mimeType?: string | null }> }>; requestCameraPermissionsAsync(): Promise<{ granted: boolean }> };
let mod: Picker | null = null;
try { mod = require('expo-image-picker') as Picker; } catch { mod = null; }
export const photosAvailable = (): boolean => mod !== null;
export async function pickPhotos(camera: boolean): Promise<Picked[] | null> {
  if (!mod) return null;
  const opts = { mediaTypes: ['images'], quality: 0.8, selectionLimit: 1 };
  if (camera && !(await mod.requestCameraPermissionsAsync()).granted) return [];
  const r = camera ? await mod.launchCameraAsync(opts) : await mod.launchImageLibraryAsync(opts);
  return r.canceled ? [] : (r.assets ?? []).map((a, i) => ({ uri: a.uri, name: a.fileName ?? `photo-${i + 1}.jpg`, type: a.mimeType === 'image/png' ? 'image/png' : 'image/jpeg' }));
}
