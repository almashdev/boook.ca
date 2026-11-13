import { androidAssetLinks } from '@/lib/native/shell';

// App links on Android: pages of boook.ca open in the app. Answers 404 until the signing certificate's fingerprint is
// set (APP_ANDROID_CERT_SHA256 in the server env; docs/apps/publish.md).
export function GET(): Response {
  const body = androidAssetLinks(process.env.APP_ANDROID_CERT_SHA256);
  return body ? Response.json(body, { headers: { 'cache-control': 'public, max-age=3600' } }) : new Response('Not found', { status: 404 });
}
