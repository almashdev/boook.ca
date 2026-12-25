import { feedPage } from '@/server/supply';

export const dynamic = 'force-dynamic';
// The listings whose home is BOOOK, for the other Almash sites (kit supply, REQ-119): public facts only, 500 a page.
export async function GET(req: Request): Promise<Response> {
  const c = new URL(req.url).searchParams.get('cursor');
  if (c !== null && !/^[sl][0-9a-f-]{36}$/.test(c)) return Response.json({ error: 'Unknown cursor.' }, { status: 400 });
  return Response.json(await feedPage(c), { headers: { 'cache-control': 'public, max-age=300' } });
}
