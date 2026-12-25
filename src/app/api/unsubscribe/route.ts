import { rpc } from '@/lib/db/repo';
import { unsubscribeValid } from '@/server/mail';
import { stopLink } from '@/server/stop-link';

// The unsubscribe link in every marketing email: opening it asks, the button (or the mail app's own one-click) does it.
export const { GET, POST } = stopLink('1', async (q) => {
  const e = q.get('e') ?? '', t = q.get('t') ?? '';
  if (!e || !t || !unsubscribeValid(e, t)) return false;
  await rpc('unsubscribe', { p_email: e });
  return true;
});
