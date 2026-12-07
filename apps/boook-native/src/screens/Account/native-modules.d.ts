// Native modules the account screens load on demand (added to package.json for this slice). Minimal types for what is used.
declare module 'expo-image-picker' {
  export function requestCameraPermissionsAsync(): Promise<{ granted: boolean }>;
  export function launchCameraAsync(o?: Record<string, unknown>): Promise<{ canceled: boolean; assets?: Array<{ uri: string; fileName?: string | null; mimeType?: string | null }> }>;
  export function launchImageLibraryAsync(o?: Record<string, unknown>): Promise<{ canceled: boolean; assets?: Array<{ uri: string; fileName?: string | null; mimeType?: string | null }> }>;
}
declare module 'expo-file-system' {
  export const cacheDirectory: string | null;
  export const EncodingType: { Base64: 'base64' };
  export function writeAsStringAsync(uri: string, content: string, o?: { encoding?: 'base64' | 'utf8' }): Promise<void>;
}
declare module 'expo-sharing' {
  export function isAvailableAsync(): Promise<boolean>;
  export function shareAsync(uri: string, o?: { mimeType?: string; dialogTitle?: string }): Promise<void>;
}
