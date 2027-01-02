import 'server-only';
import { rpc } from '@/lib/db/repo';
import type { Campaign } from '@/lib/campaigns';
import { env, isProduction } from './env';
import { renderMail, unsubscribeUrl } from './mail';

/** The email of a campaign to one person. */
export function campaignMail(c: Campaign, name: string | null, unsubscribe: string) {
  const data = { ...c, name, address: c.address ?? '' };
  return c.kind === 'new_places' ? renderMail('new_places', data, unsubscribe) : renderMail('campaign_email', data, unsubscribe);
}
/** Every minute (0285): new places once a week, then a few emails of what an Admin approved. The database decides who, and marks each person in the same step as their email. */
export async function sendCampaigns(): Promise<{ queued: number; opened: number }> {
  if (isProduction() && !env('LINK_SIGNING_KEY')) return { queued: 0, opened: 0 };   // no link to unsubscribe: nothing goes out
  const opened = await rpc<number>('new_places_open');
  let queued = 0, bad = 0;
  for (const r of await rpc<Array<{ email: string; name: string | null; mail: Campaign }>>('campaign_next', { p_limit: 25 })) {
    try {
      if (r.mail.kind === 'new_places' && !r.mail.places.length) continue;   // every one was taken off since
      const link = unsubscribeUrl(r.email), m = await campaignMail(r.mail, r.name, link);
      if (await rpc<boolean>('campaign_queue', { p_campaign: r.mail.id, p_email: r.email, p_subject: m.subject, p_html: m.html, p_text: m.text, p_unsubscribe: link })) queued++;
    } catch { bad++; }
  }
  if (bad) throw new Error(`${bad} campaign emails could not be queued`);
  return { queued, opened };
}
