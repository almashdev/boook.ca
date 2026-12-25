import { NextResponse } from 'next/server';
import { isService, isSlug } from '@/lib/cross-sell';
import { origin } from '@/server/env';
import { recordClick } from '@/server/referrals';

// One click on a QR choice (REQ-026): count it against the property, then send the guest to the partner the Admin set,
// or to the contact page while none is set. 307 so the choice can change.
export const dynamic = 'force-dynamic';
export async function GET(req: Request, { params }: { params: Promise<{ service: string }> }): Promise<Response> {
  const service = (await params).service; const u = new URL(req.url); const p = u.searchParams.get('p'); const slug = p && isSlug(p) ? p : null;
  if (service === 'tickets') return NextResponse.redirect(`${origin()}/book`, 308);   // no longer offered (lib/offer.ts); old signs still carry it
  if (!isService(service)) return new NextResponse('Not found', { status: 404 });
  const to = await recordClick(slug, service, req.headers).catch(() => null);
  return NextResponse.redirect(to ?? `${origin()}/contact?topic=${service}`, 307);
}
