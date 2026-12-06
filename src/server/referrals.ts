import 'server-only';
import { headers } from 'next/headers';
import { addressKey } from '@almash/kit/security';
import { rpc } from '@/lib/db/repo';
import { looksLikeBot, partnerUrl, type ServiceId } from '@/lib/cross-sell';
import { env, rateIp } from './env';

// The cross-sell QR (REQ-026): a scan and a click are counted against the property. The database limits one count per visitor per hour.
const visitorKey = async (h: Headers) => addressKey(rateIp(h), env('VISITOR_SALT') ?? 'local');

/** Counts a scan of the property's QR code; a crawler is not counted. False when the property is not a live one. */
export async function recordScan(slug: string): Promise<boolean> {
  const h = await headers();
  if (looksLikeBot(h.get('user-agent'))) return true;
  const r = await rpc<{ ok: boolean }>('referral_scan', { p_slug: slug, p_key: await visitorKey(h) }).catch(() => ({ ok: true }));
  return r.ok;
}

/** Counts a click on one choice and returns where to send the guest: the Admin's partner address with the property as the source, or null. */
export async function recordClick(slug: string | null, service: ServiceId, h: Headers): Promise<string | null> {
  const bot = looksLikeBot(h.get('user-agent'));
  const r = await rpc<{ url: string | null }>('referral_click', { p_slug: bot ? '' : (slug ?? ''), p_service: service, p_key: await visitorKey(h) }).catch(() => ({ url: null }));
  return r.url ? partnerUrl(r.url, service, slug) : null;
}

export interface OwnerReferrals { scans: number; scans30: number; clicks: Partial<Record<ServiceId, number>> }
export const ownerReferrals = (session: string, listing: string) => rpc<OwnerReferrals>('owner_referrals', { p_session: session, p_listing: listing });
