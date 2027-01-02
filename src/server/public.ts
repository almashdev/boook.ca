import 'server-only';
import { rpc } from '@/lib/db/repo';
import type { PriceUnit } from '@/lib/money';
import { smallRental } from '@/lib/offer';
import { cached } from './page-cache';

// Public reads. Each is one database function behind the page cache (src/server/page-cache.ts): 30 seconds in this
// process, the database's read cache for the search pages, and the last good copy when the database is busy.
export interface Listing {
  slug: string; category: 'property' | 'vehicle' | 'boat' | 'club' | 'event'; title: string; description: string; search_copy: string | null;
  location: string; market: string; city_id: string | null; city: string | null; area_id: string | null; area: string | null;
  price_cents: number; price_unit: PriceUnit; monthly_price_cents: number | null; max_guests: number; images: string[]; available: boolean; featured: boolean; is_sample: boolean;
  property_type: string | null; property_type_label: string | null; bedrooms: number | null; beds: number | null; baths: number | null; amenities: string[];
  house_rules: string | null; check_in_time: string | null; check_out_time: string | null; updated_at: string; taken?: Array<[string, string]>;
  /** on its own page: when it came on the site, and if BOOOK manages it for an owner */ since?: string; has_owner?: boolean;
  instant_book?: boolean; min_nights?: number; cleaning_fee_cents?: number; weekend_price_cents?: number | null;
}
export interface Settings {
  brand_name: string; contact_email: string; phone_e164: string | null; whatsapp_on: boolean; reply_promise: string | null; check_in_time: string; check_out_time: string;
  cancellation_tiers: Array<{ days_before: number; refund_pct: number }>; owner_cleaning_fee_to: string;
  deposit_rule: string | null; cancellation_rule: string | null; fee_tiers: Array<{ from: number; to: number | null; pct: number }>;
  calculator: { property: Record<string, number> }; categories: Array<{ id: string; label: string }>;
  samples_visible: boolean; phone_box: { photos: boolean; free: number; skip: boolean }; game_enabled: boolean; game_code_days: number; game_trigger_seconds: number; game_kinds: string[];
  /** The Interac e-Transfer email an offer shows while card payments are off (0058). */
  etransfer_email: string;
  /** Days Lens keeps clicks and page copies (app.lens_setting, 0085), for the privacy page. */
  lens_keep_days: number;
  /** Days a contact typed into an unsent form is kept (setting leads_unsent), for the privacy page. */
  lead_keep_days: number;
}
export interface SeoPage { type: { id: string; label: string; plural: string }; place: { id: string; kind: 'city' | 'area'; name: string; city_id: string; city: string; region: string };
  length: 'monthly' | null; count: number; facts: Array<[string, string]>; properties: Listing[]; lastmod: string; indexable: boolean; path: string }

const shared = <T>(key: string, load: () => Promise<T>): Promise<T> => cached(key, load);

const FALLBACK: Settings = { brand_name: 'BOOOK', contact_email: 'hello@boook.ca', phone_e164: null, whatsapp_on: false, reply_promise: null, check_in_time: '16:00', check_out_time: '11:00', cancellation_tiers: [], owner_cleaning_fee_to: 'boook', deposit_rule: null, cancellation_rule: null,
  fee_tiers: [], calculator: { property: {} }, categories: [], samples_visible: false, phone_box: { photos: false, free: 4, skip: true }, game_enabled: false, game_code_days: 7, game_trigger_seconds: 15, game_kinds: [], etransfer_email: '', lens_keep_days: 30, lead_keep_days: 180 };
/** What our people tell customers, as far as the website may say it too (0300): read with the facts of the website's AI. */
export const siteKnown = () => shared('site-knowledge', () => rpc<Array<{ ask: string; answer: string }>>('site_knowledge')).catch(() => []);
export const settings = (): Promise<Settings> => shared('settings', async () => ({ ...FALLBACK, ...(await rpc<Partial<Settings>>('public_settings')) })).catch(() => FALLBACK);
/** Gift cards are for sale: then the site links to their page (0280). */
export const giftsOnSale = (): Promise<boolean> => shared('gifts', async () => (await rpc<{ on: boolean }>('gift_terms')).on).catch(() => false);
// Only real listings (owner, Dec 24): the samples that filled the early site are on no page, whatever the old setting says. Their rows and
// any request made about one are kept.
export const catalogue = (): Promise<Listing[]> => shared('catalogue', async () => (await rpc<Listing[]>('catalogue')).filter((l) => !l.is_sample));
export interface ListingReviews { count: number; average: number | null; items: Array<{ rating: number; body: string | null; author: string; stayed_on: string | null; source: string; reply: string | null; at: string }> }
/** Published reviews of one place: the real average and count, and the newest six with their source. */
export const listingReviews = (slug: string): Promise<ListingReviews | null> => (/^[a-z0-9][a-z0-9-]{1,99}$/.test(slug) ? rpc<ListingReviews | null>('listing_reviews', { p_slug: slug }) : Promise.resolve(null));
export const listingPage = (slug: string): Promise<Listing | null> => (/^[a-z0-9][a-z0-9-]{1,99}$/.test(slug) ? rpc<Listing | null>('listing_page', { p_slug: slug }).then((l) => (l?.is_sample ? null : l)) : Promise.resolve(null));
export const seoPage = (type: string, length: string | null, place: string): Promise<SeoPage | null> =>
  (/^[a-z][a-z0-9-]{1,79}$/.test(type) && /^[a-z][a-z0-9-]{1,79}$/.test(place) ? cached(`seo:${type}:${length ?? ''}:${place}`, () => rpc<SeoPage | null>('seo_page', { p_type: type, p_length: length, p_place: place }), { database: true }) : Promise.resolve(null));
export interface Nearby { id: string; kind: 'area' | 'poi'; name: string; poi_kind: string | null; km: number }
export const nearby = (place: string): Promise<Nearby[]> => cached(`near:${place}`, () => rpc<Nearby[]>('place_nearby', { p_place: place, p_limit: 6 }), { database: true }).catch(() => []);
export const gatedPages = (): Promise<Array<{ path: string; title: string; lastmod: string }>> => shared('gated', async () => (await rpc<Array<{ path: string; title: string; lastmod: string }>>('seo_gated_list')).filter((p) => smallRental(p.path)));
// REQ-148 (0060): the rows the tick stores every 10 minutes, not the live build of every place page on each request
export const sitemapPages = (): Promise<Array<{ path: string; lastmod: string }>> => shared('sitemap', () => rpc<Array<{ path: string; lastmod: string }>>('sitemap_list_stored'));
export const myRequest = (token: string) => (/^[a-f0-9]{32,80}$/.test(token) ? rpc<Record<string, unknown> | null>('my_request', { p_token: token }) : Promise.resolve(null));
