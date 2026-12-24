import { Linking } from 'react-native';

/**
 * Opens an address outside the app: mail, phone, maps, a payment setup page, a signed file. The pages this app shows itself
 * are listed in nav/android-links.ts, so an address of the server (/api, /staff/app-handoff, a signed PDF) opens in the
 * phone's browser and does not come straight back here.
 */
export async function openOutside(url: string): Promise<boolean> {
  try { await Linking.openURL(url); return true; } catch { return false; }
}
