import 'server-only';
import { origin } from './env';

/** The two answers of a stop link in an email. Opening the link changes nothing: mail scanners open every link, so it goes to
 *  the page that asks. The page's button posts back with `page=1` and lands on the answer; a mail app's own one-click
 *  (RFC 8058) posts without it and gets a plain status. */
export function stopLink(done: '1' | 'dates', stop: (q: URLSearchParams) => Promise<boolean>) {
  // the site's own address, never the request's: behind the proxy the request carries the container's name
  const page = (q: string) => Response.redirect(`${origin()}/unsubscribe?${q}`, 303);
  return {
    async GET(req: Request): Promise<Response> {
      const from = new URL(req.url).searchParams, q = new URLSearchParams({ ask: done });
      for (const k of ['e', 't']) { const v = from.get(k); if (v) q.set(k, v.slice(0, 254)); }
      return page(q.toString());
    },
    async POST(req: Request): Promise<Response> {
      const ok = await stop(new URL(req.url).searchParams).catch(() => false);
      const byPage = (await req.formData().catch(() => null))?.get('page') === '1';
      return byPage ? page(`done=${ok ? done : '0'}`) : new Response(null, { status: ok ? 200 : 400 });
    }
  };
}
