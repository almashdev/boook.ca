export const dynamic = 'force-dynamic';
// The IndexNow key file (keyLocation in every submission). 404 until a key is configured.
export function GET(): Response {
  const key = process.env.INDEXNOW_KEY;
  return key ? new Response(key, { headers: { 'content-type': 'text/plain; charset=utf-8' } }) : new Response('Not found', { status: 404 });
}
