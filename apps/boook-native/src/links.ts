import { openBrowserAsync } from 'expo-web-browser';
import { Linking } from 'react-native';

/**
 * Opens an address outside the app. Our own web addresses (a calendar file, a signed PDF) open in the phone's browser window
 * over the app: on Android a plain link to boook.ca would come straight back into this app. Everything else goes to its own app.
 */
export async function openOutside(url: string): Promise<boolean> {
  try { if (/^https:\/\/(www\.)?boook\.ca\//i.test(url)) await openBrowserAsync(url); else await Linking.openURL(url); return true; } catch { return false; }
}
