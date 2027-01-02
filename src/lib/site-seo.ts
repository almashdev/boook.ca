import type { SiteSeo } from '@almash/kit/seo';

// One SEO configuration for the site: every page, the sitemap, robots.txt and the audit read it.
export const ORIGIN = (process.env.APP_URL ?? 'https://boook.ca').replace(/\/$/, '');
export const SITE: SiteSeo = {
  origin: ORIGIN,
  name: 'BOOOK',
  titleSuffix: ' | BOOOK',
  locale: 'en-CA',
  defaultImage: '/og?title=Book%20with%20more',
  twitter: 'boookca',
  profiles: ['https://instagram.com/boookca'],
  logo: '/apple-icon.png'
};
export const BRAND = { black: '#0A0A0A', gold: '#C9A84C', sand: '#E8E0D4', muted: '#F5F3F0' } as const;
export const PRIVATE_PATHS = ['/admin', '/investor', '/staff', '/break-glass', '/offer', '/invoice', '/pay', '/account-link', '/account-email', '/claim', '/account', '/sso', '/api/', '/internal/', '/my-request', '/call/', '/unsubscribe', '/owner/', '/owner$', '/partners/portal/', '/r/', '/q/', '/go/', '/saved', '/sign/'] as const;
export const SUMMARY = 'BOOOK is for booking cars, boats, jet skis, small stays and chauffeurs: our own small stays in Toronto and the GTA, cars through CarmaCars.ca, and local businesses across Canada.';
