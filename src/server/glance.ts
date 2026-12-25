import 'server-only';
import { runLive, type LivePhone } from '@almash/kit/glance';
import { rpc } from '@/lib/db/repo';
import { GLANCE_MIN_APP, glanceView, LOOK, type GlanceFacts } from '@/features/mobile/glance-view';
import { liveSender } from './push';

// The Lock Screen and Dynamic Island card while the app is closed (REQ-120): each minute the phones that are due, or that a
// change just touched (0174), are looked at, and a card is started, changed or ended through Firebase.
export async function runGlance() {
  const send = liveSender();
  if (!send) return { waiting: true };
  return runLive({
    due: (limit) => rpc<LivePhone[]>('glance_look', { p_limit: limit }),
    view: async (who) => glanceView(await rpc<GlanceFacts>('glance_facts', { p_who: who })).view,
    send,
    done: (results) => rpc('glance_result', { p: results })
  }, { look: LOOK, minApp: GLANCE_MIN_APP });
}
