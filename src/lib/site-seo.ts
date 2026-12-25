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
export const PRIVATE_PATHS = ['/admin', '/investor', '/staff', '/break-glass', '/offer', '/pay', '/account-link', '/claim', '/account', '/sso', '/api/', '/internal/', '/my-request', '/unsubscribe', '/owner', '/partners/portal/', '/r/', '/q/', '/go/', '/saved'] as const;
export const SUMMARY = 'BOOOK rents and manages short-term and monthly stays in Toronto and the GTA, with vehicles, boats, clubs and events to add to a trip. Property and vehicle owners can have their listings managed.';
