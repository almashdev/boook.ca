import { rpc } from '@/lib/db/repo';
import { stopLink } from '@/server/stop-link';

// The stop link in a date alert: it ends every alert of that address.
export const { GET, POST } = stopLink('dates', async (q) => { const t = q.get('t') ?? ''; return /^[a-f0-9]{64}$/.test(t) && await rpc<boolean>('date_watch_stop', { p_token: t }); });
