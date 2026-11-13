import { call, has, platform } from '@/lib/native/bridge';

// Phone alerts in the store app: ask the phone's permission once, then hand the device's Firebase token to the site.
// The server keeps it only for a signed-in guest or staff member; nothing is sent until the Firebase service account
// is set on the server.
const SENT = 'bk-app-token';
export async function sendAppToken(token: string): Promise<void> {
  try {
    if (window.sessionStorage.getItem(SENT) === token) return;
    const r = await fetch('/api/app/push', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, platform: platform() ?? 'android' }) });
    if (r.ok) window.sessionStorage.setItem(SENT, token);
  } catch { /* the next page tries again */ }
}
export async function registerAppPush(): Promise<void> {
  if (!has('FirebaseMessaging')) return;
  try {
    let p = await call<{ receive: string }>('FirebaseMessaging', 'checkPermissions');
    if (p.receive === 'prompt' || p.receive === 'prompt-with-rationale') p = await call<{ receive: string }>('FirebaseMessaging', 'requestPermissions');
    if (p.receive !== 'granted') return;
    if (platform() === 'android') await call('FirebaseMessaging', 'createChannel', { id: 'alerts', name: 'Boook alerts', importance: 4 }).catch(() => undefined);
    const t = await call<{ token?: string }>('FirebaseMessaging', 'getToken');
    if (t.token) await sendAppToken(t.token);
  } catch { /* alerts stay off on this phone */ }
}
