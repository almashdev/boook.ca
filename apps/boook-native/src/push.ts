import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { getInitialNotification, getMessaging, getToken, onMessage, onNotificationOpenedApp, onTokenRefresh, registerDeviceForRemoteMessages } from '@react-native-firebase/messaging';
import { api, platform } from './session';

// Phone alerts: the site sends through Firebase Cloud Messaging on both platforms (@almash/kit/push; iPhone through
// APNs with the key in Firebase), so the app registers its FCM token, never the raw APNs one. The topics and quiet hours
// are the person's notification choices on the server. Standard file from the kit (node_modules/@almash/kit/bin/native-app-scaffold.mjs).
Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: true }) });

async function fcmToken(): Promise<string> {
  if (platform === 'ios') await registerDeviceForRemoteMessages(getMessaging());
  return getToken(getMessaging());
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
  stopRefresh = onTokenRefresh(getMessaging(), (t) => { void api.pushRegister(t, platform, device()); });
}
/**
 * A tapped alert opens its page, once: on an iPhone Firebase and the phone's own alerts both report the same tap. An alert
 * that arrives while the app is open is shown by the phone itself on an iPhone; Android shows nothing by itself, so the app does.
 */
export function onAlertTap(open: (url: string) => void): () => void {
  const m = getMessaging(); let last = { url: '', at: 0 };
  const go = (d?: Record<string, unknown> | null) => {
    const url = d?.url;
    if (typeof url !== 'string' || !url || (url === last.url && Date.now() - last.at < 2000)) return;
    last = { url, at: Date.now() }; open(url);
  };
  getInitialNotification(m).then((x) => go(x?.data)).catch(() => {});
  const a = onNotificationOpenedApp(m, (x) => go(x?.data));
  const b = platform === 'android' ? onMessage(m, (x) => { void Notifications.scheduleNotificationAsync({ content: { title: x.notification?.title ?? 'BOOOK', body: x.notification?.body ?? '', data: x.data }, trigger: { channelId: 'alerts' } }).catch(() => {}); }) : null;
  const c = Notifications.addNotificationResponseReceivedListener((x) => { go(x.notification.request.content.data as Record<string, unknown> | undefined); });
  return () => { a(); b?.(); c.remove(); };
}
export async function turnOffAlerts(): Promise<void> {
  const t = Device.isDevice ? await fcmToken().catch(() => null) : null;
  await api.pushRemove(t);
}
