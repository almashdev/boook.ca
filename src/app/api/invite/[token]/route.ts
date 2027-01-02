import { inviteDownload } from '@/server/invites';

// The link in a calendar invite email, for a mail app that does not show the file in it. The token is random and stands only in that email.
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }): Promise<Response> {
  const { token } = await params, file = /^[a-f0-9]{64}$/.test(token) ? await inviteDownload(token) : null;
  if (!file) return new Response('Not found', { status: 404 });
  return new Response(file, { headers: { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': 'attachment; filename="boook.ics"', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
}
