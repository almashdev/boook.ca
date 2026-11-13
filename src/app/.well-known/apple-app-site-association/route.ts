import { appleAppSiteAssociation } from '@/lib/native/shell';

// Universal links on iPhone: pages of boook.ca open in the app. Answers 404 until the Apple team id is set
// (APP_APPLE_TEAM_ID in the server env; docs/apps/publish.md).
export function GET(): Response {
  const body = appleAppSiteAssociation(process.env.APP_APPLE_TEAM_ID);
  return body ? Response.json(body, { headers: { 'cache-control': 'public, max-age=3600' } }) : new Response('Not found', { status: 404 });
}
