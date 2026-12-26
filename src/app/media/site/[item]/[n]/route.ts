import { rpc } from '@/lib/db/repo';
import { sitePhoto } from '@/server/site-photo';

// A photo from a business's own website, served from our address (REQ-140): the page never shows whose server it is on. The
// address of the file comes from the database only, and only while the photo may be shown.
export const dynamic = 'force-dynamic';
export async function GET(req: Request, { params }: { params: Promise<{ item: string; n: string }> }): Promise<Response> {
  const { item, n } = await params, gone = () => new Response('Not found', { status: 404 });
  if (!/^[0-9a-f-]{36}$/.test(item) || !/^\d{1,2}$/.test(n)) return gone();
  const url = await rpc<string | null>('supply_photo_source', { p_item: item, p_n: Number(n) });
  const body = url ? await sitePhoto(url, new URL(req.url).searchParams.get('w') === '256' ? 256 : 1280) : null;
  if (!body) return gone();
  return new Response(body as BodyInit, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; img-src 'self'; sandbox" } });
}
