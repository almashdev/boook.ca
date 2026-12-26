import type { NextConfig } from 'next';

// Hosting (docs/hosting/README.md): the self-contained Node server (.next/standalone) in this business's container on
// the Almash server, behind Caddy. Cloudflare is DNS and proxy only. No Vercel, no Workers.
const PRIVATE = ['/admin', '/staff', '/break-glass', '/offer', '/pay', '/account-link', '/account', '/sso', '/api', '/internal', '/my-request', '/unsubscribe', '/owner', '/partners/portal', '/r', '/q', '/go', '/saved', '/sign'];
const noindex = [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }];

// The SEO grid reads the world place files at run time (src/lib/seo-grid/places.ts), so the standalone build must carry them.
const PLACES = ['./node_modules/@almash/kit/data/world-places/*', './node_modules/@almash/kit/data/place-data/*'];
const GRID = ['/stays', '/stays/[...slug]', ...['boats', 'cars', 'car-models', 'chauffeur', 'host'].flatMap((r) => [`/${r}`, `/${r}/[...slug]`]), '/tickets/[[...slug]]', '/manage/[[...slug]]', '/compare', '/compare/[...slug]', '/for', '/for/[...slug]', '/in', '/in/[...slug]', '/sitemap-grid.xml', '/sitemaps/[file]'];

const config: NextConfig = {
  output: 'standalone',
  outputFileTracingIncludes: Object.fromEntries(GRID.map((r) => [r, PLACES])),
  reactStrictMode: true,
  poweredByHeader: false,
  // a PDF to sign can be 15 MB (REQ-112)
  experimental: { proxyClientMaxBodySize: '16mb' },
  // images come pre-sized; no runtime resizing
  images: { unoptimized: true },
  transpilePackages: ['@almash/kit'],
  serverExternalPackages: ['postgres'],
  // the Search Console and Bing verification slot (kit 0.1.7)
  async rewrites() {
    return [
      { source: '/:file(google[0-9a-z]+\\.html)', destination: '/api/site-verification/:file' },
      { source: '/BingSiteAuth.xml', destination: '/api/site-verification/BingSiteAuth.xml' }
    ];
  },
  async headers() {
    return [
      // src/proxy.ts adds the nonce content security policy per request; these fixed headers go on every answer
      { source: '/:path*', headers: [
        { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=(self), payment=(self), usb=(), interest-cohort=()' },
        { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' }
      ] },
      ...PRIVATE.flatMap((p) => [{ source: p, headers: noindex }, { source: `${p}/:path*`, headers: noindex }]),
      ...(process.env.APP_ENV === 'staging' ? [{ source: '/:path*', headers: noindex }] : [])
    ];
  },
  // the existing site's redirects, kept
  async redirects() {
    return [
      { source: '/examples/:name.jpg', destination: '/examples/:name.webp', permanent: true },
      { source: '/for-owners', destination: '/owners', permanent: true },
      { source: '/for-vehicles', destination: '/post-a-listing', permanent: true },
      { source: '/for-investors', destination: '/owners', permanent: true },
      { source: '/concierge', destination: '/book', permanent: true },
      // the app's screen of the prize games has an address; the website offers the game on every page
      { source: '/play', destination: '/', permanent: false },
      { source: '/calculator', destination: '/owners#calculator', permanent: false }
    ];
  }
};

export default config;
