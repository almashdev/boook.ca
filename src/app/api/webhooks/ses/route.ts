import { sesEvents, verifySns } from '@almash/kit/email';
import { rpc } from '@/lib/db/repo';
import { env } from '@/server/env';
import { noticeFresh } from '@/lib/webhook-age';

// Bounces and complaints from SES arrive through SNS. The signature is verified on the raw body and the notice must be fresh; anything else is refused.
export async function POST(req: Request): Promise<Response> {
  const raw = await req.text();
  const v = await verifySns(raw, { topicArn: env('SES_TOPIC_ARN') });
  if (!v.ok) return new Response('refused', { status: 403 });
  const m = v.message as unknown as { Type?: string; SubscribeURL?: string; Message?: string; Timestamp?: string };
  // a genuine notice sent again later (a replay) is refused: older than an hour, or dated in the future
  if (!noticeFresh(m.Timestamp)) return new Response('refused', { status: 403 });
  if (m.Type === 'SubscriptionConfirmation' && m.SubscribeURL) { await fetch(m.SubscribeURL, { signal: AbortSignal.timeout(5000) }).catch(() => undefined); return new Response('ok'); }
  for (const e of sesEvents(m.Message ?? '')) await rpc('email_suppress', { p_address: e.email, p_reason: e.kind });
  return new Response('ok');
}
