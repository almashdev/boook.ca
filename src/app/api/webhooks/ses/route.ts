import { sesEvents, verifySns } from '@almash/kit/email';
import { rpc } from '@/lib/db/repo';
import { env } from '@/server/env';
import { noticeFresh } from '@/lib/webhook-age';

// Bounces and complaints from SES arrive through SNS. The signature is verified on the raw body, the notice must be fresh and come from
// our own topic; anything else is refused. Anybody can make an Amazon topic, so without ours the route is off, and so are the invitations.
// Every business on the server hears about every email: the database counts only an address this site wrote to, stops writing to it and
// opens a To do to call the person (0262). The topic is SES_TOPIC_ARN, or the one the server shares with every business (SES_SNS_TOPIC_ARN).
export async function POST(req: Request): Promise<Response> {
  const topicArn = env('SES_TOPIC_ARN') ?? env('SES_SNS_TOPIC_ARN');
  if (!topicArn) return new Response('not configured', { status: 503 });
  const raw = await req.text();
  const v = await verifySns(raw, { topicArn });
  if (!v.ok) return new Response('refused', { status: 403 });
  const m = v.message as unknown as { Type?: string; SubscribeURL?: string; Message?: string; Timestamp?: string };
  // a genuine notice sent again later (a replay) is refused: older than an hour, or dated in the future
  if (!noticeFresh(m.Timestamp)) return new Response('refused', { status: 403 });
  if (m.Type === 'SubscriptionConfirmation' && m.SubscribeURL) {
    // Amazon asks again when this fails
    if (!(await fetch(m.SubscribeURL, { signal: AbortSignal.timeout(5000) }).catch(() => null))?.ok) return new Response('not confirmed', { status: 502 });
    await rpc('mail_events_seen');
    return new Response('ok');
  }
  for (const e of sesEvents(m.Message ?? '')) await rpc('mail_event', { p_address: e.email, p_kind: e.kind });
  await rpc('mail_events_seen');
  return new Response('ok');
}
