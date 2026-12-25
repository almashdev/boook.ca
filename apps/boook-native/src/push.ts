import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import messaging from '@react-native-firebase/messaging';
import { api, platform } from './session';

// Phone alerts: the site sends through Firebase Cloud Messaging on both platforms (@almash/kit/push; iPhone through
// APNs with the key in Firebase), so the app registers its FCM token, never the raw APNs one. The topics and quiet hours
// are the person's notification choices on the server. Standard file from the kit (node_modules/@almash/kit/bin/native-app-scaffold.mjs).
Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: true }) });

async function fcmToken(): Promise<string> {
  if (platform === 'ios') await messaging().registerDeviceForRemoteMessages();
  return messaging().getToken();
}
/** The channel the site sends to on Android ('alerts' in @almash/kit/push): without it Android files alerts under "Other". */
const channel = () => (platform === 'android' ? Notifications.setNotificationChannelAsync('alerts', { name: 'BOOOK alerts', importance: Notifications.AndroidImportance.HIGH, lightColor: '#C9A84C' }) : Promise.resolve(null));
const device = () => Device.modelName ?? 'Phone';

export async function turnOnAlerts(): Promise<{ ok: boolean; message: string }> {
  if (!Device.isDevice) return { ok: false, message: 'Alerts work on a phone, not a simulator.' };
  await channel();
  const cur = await Notifications.getPermissionsAsync();
  const p = cur.granted ? cur : await Notifications.requestPermissionsAsync();
  if (!p.granted) return { ok: false, message: 'Alerts are off for BOOOK in your phone settings. Turn them on there, then try again.' };
  const r = await api.pushRegister(await fcmToken(), platform, device());
  if (!r.ok) return { ok: false, message: r.error };
  return { ok: true, message: 'Alerts are on for this phone.' };
}
let stopRefresh: (() => void) | null = null;
/** Re-register on every start and whenever Firebase rotates the token, so alerts never stop silently. */
export async function refreshAlerts(): Promise<void> {
  const p = await Notifications.getPermissionsAsync();
  if (p.granted) await channel();
  if (p.granted && Device.isDevice) await api.pushRegister(await fcmToken(), platform, device());
  stopRefresh?.();
  stopRefresh = messaging().onTokenRefresh((t) => { void api.pushRegister(t, platform, device()); });
}
/** A tapped alert opens its page. An alert that arrives while the app is open is shown too (Firebase only draws it when it is closed). */
export function onAlertTap(open: (url: string) => void): () => void {
  const m = messaging(), go = (d?: Record<string, unknown> | null) => { if (typeof d?.url === 'string' && d.url) open(d.url); };
  m.getInitialNotification().then((x) => go(x?.data)).catch(() => {});
  const a = m.onNotificationOpenedApp((x) => go(x?.data));
  const b = m.onMessage((x) => { void Notifications.scheduleNotificationAsync({ content: { title: x.notification?.title ?? 'BOOOK', body: x.notification?.body ?? '', data: x.data }, trigger: platform === 'android' ? { channelId: 'alerts' } : null }).catch(() => {}); });
  const c = Notifications.addNotificationResponseReceivedListener((x) => { go(x.notification.request.content.data as Record<string, unknown> | undefined); });
  return () => { a(); b(); c.remove(); };
}
export async function turnOffAlerts(): Promise<void> {
  const t = Device.isDevice ? await fcmToken().catch(() => null) : null;
  await api.pushRemove(t);
}
