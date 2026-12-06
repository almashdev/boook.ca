import 'server-only';
import { parseFcmAccount, sendFcm, type FcmDue } from '@almash/kit/push';
import { rpc } from '@/lib/db/repo';
import { env } from './env';

// Phone alerts to the store app. An alert is queued per person and moment in the database (once each) and sent by the
// minute tick through Firebase. Until FCM_SERVICE_ACCOUNT is in the server env nothing is sent and the queue is short
// lived (a day), so switching alerts on never floods anyone.
export async function queuePush(customerId: string | null | undefined, title: string, body: string, url: string, tag: string): Promise<void> {
  if (!customerId) return;
  await rpc('push_queue', { p_customer: customerId, p_title: title, p_body: body, p_url: url, p_tag: tag }).catch(() => console.error('a phone alert could not be queued'));
}
export async function sendPush(): Promise<{ due: number; sent: number }> {
  const acc = parseFcmAccount(env('FCM_SERVICE_ACCOUNT'));
  if (!acc) return { due: 0, sent: 0 };
  const due = await rpc<Array<FcmDue & { id: number }>>('push_due', { p_limit: 100 });
  const out: Array<{ id: number; outcome: string }> = [];
  for (const d of due) out.push({ id: d.id, outcome: (await sendFcm(d, acc, { name: 'BOOOK', color: '#C9A84C' })).outcome });
  if (out.length) await rpc('push_result', { p: out });
  return { due: due.length, sent: out.filter((o) => o.outcome === 'sent').length };
}
