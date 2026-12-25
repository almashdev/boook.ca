import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { addPushToStartTokenListener } from 'expo-widgets';
import { report } from '@almash/kit/native-app/problem';
import { createGlance, type GlanceAnswer, type HomeWidget, type LiveFactory } from '@almash/kit/native-app/glance';
import { widgetPictures } from '@almash/kit/native-app/glance-pictures';
import { getStaffToken, staffApi } from './api-staff';
import { onSent } from './net';
import { fcmToken } from './push';
import { changesGlance } from './quick';
import { api, getToken, platform, siteOrigin } from './session';
import home from './widgets/glance';
import live from './widgets/live';
import { look } from './widgets/look';

// The Home Screen and Lock Screen widget, and the card on the Lock Screen and in the Dynamic Island (REQ-120). The words come
// from the site (src/features/mobile/glance-view.ts). A phone with a staff sign-in shows the staff day, else the guest's or
// owner's. A keychain that is still locked throws, which leaves everything as it is.
export const glance = createGlance({
  platform, app: Constants.expoConfig?.version ?? '0.0.0', look, home: home as HomeWidget | null, live: live as LiveFactory | null,
  pictures: widgetPictures(siteOrigin),
  onStartToken: addPushToStartTokenListener,
  phone: async () => (Device.isDevice ? fcmToken() : null),
  async read(p): Promise<GlanceAnswer> {
    const [staff, guest] = await Promise.all([getStaffToken(), getToken()]);
    for (const ask of [...(staff ? [staffApi.glance] : []), ...(guest ? [api.glance] : [])]) {
      const r = await ask(p);
      if (r.ok) return r.data;
      if (r.code !== 'auth') return null; // offline or busy; only a sign-in that is over moves on to the next one
    }
    if (p.token) await api.glanceForget(p.token);
    return 'out';
  },
  async card(c) {
    const staff = await getStaffToken();
    let r = staff ? await staffApi.glanceCard(c) : await api.glanceCard(c);
    if (staff && !r.ok && r.code === 'auth') r = await api.glanceCard(c);
    if (!r.ok) throw new Error(`glance card: ${r.code}`);
  },
  report: (e, part) => report(e, `glance ${part}`)
});
onSent((url, body) => { if (changesGlance(url, body)) void glance.run(true); });
