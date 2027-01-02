import 'server-only';
import { rpc } from '@/lib/db/repo';
import { appLabel, isDeviceId } from '@/lib/device';

/** After a sign-in in the app, whichever way: notes the phone, so a new one is told. An app from before this sends no device. Never stops the sign-in. */
export async function phoneSeen(session: string, b: Record<string, unknown>): Promise<void> {
  if (isDeviceId(b.device)) await rpc('account_device', { p_session: session, p_device: b.device, p_label: appLabel(b.platform) }).catch(() => console.error('the device of a sign-in could not be noted'));
}
