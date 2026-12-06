// The four cross-sell choices behind a property's QR code (REQ-026). One list, used by the landing page, the redirect, the
// printable sign and the reports.
export const SERVICES = [
  { id: 'cars', title: 'Car rentals', line: 'Pick up a car for your stay, by the day or the week.' },
  { id: 'boats', title: 'Boat and jet ski rentals', line: 'Get out on the water: boats, jet skis, kayaks and more.' },
  { id: 'tickets', title: 'Tickets', line: 'Concerts, games, shows and attractions, ordered through us.' },
  { id: 'chauffeur', title: 'Chauffeur service', line: 'Airport rides, nights out and events with a driver.' }
] as const;
export type ServiceId = (typeof SERVICES)[number]['id'];
export const isService = (v: string): v is ServiceId => SERVICES.some((s) => s.id === v);
export const isSlug = (v: string): boolean => /^[a-z0-9][a-z0-9-]{1,99}$/.test(v);
/** The address the QR code carries for one property: short, so the code stays easy to scan. */
export const qrAddress = (origin: string, slug: string): string => `${origin}/q/${slug}`;
/** A crawler is not a guest: its visits are not counted. */
export const looksLikeBot = (ua: string | null): boolean => !ua || /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|curl|wget|python|node-fetch/i.test(ua);
/** The partner address with the property as the source, so the partner can see which property sent the guest. */
export function partnerUrl(base: string, service: ServiceId, slug: string | null): string {
  const u = new URL(base);
  u.searchParams.set('utm_source', 'boook'); u.searchParams.set('utm_medium', 'qr'); u.searchParams.set('utm_campaign', service);
  if (slug) u.searchParams.set('utm_content', slug);
  return u.toString();
}
