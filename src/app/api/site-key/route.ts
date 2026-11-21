import { env } from '@/server/env';

export const dynamic = 'force-dynamic';
// The public Turnstile site key, read when a page loads (never at build time: the CI image builds without keys).
// A site key is public by design; the secret stays on the server.
export function GET(): Response {
  return Response.json({ turnstile: env('TURNSTILE_SITE_KEY') ?? null }, { headers: { 'cache-control': 'public, max-age=300' } });
}
