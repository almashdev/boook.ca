import { beginCustomerSignIn } from '@almash/kit/customer-login';

// Is the Almash login switched on for this site in the hub? A sign-in with no person in it is sent on to the hub's sign-in
// page when it is, and back with "switched_off" when it is not. A hub that does not answer counts as off.
// Kept for a minute. To move to the kit's customer-login (almash docs/handoff/SHARED_TODO.md).
const KEEP_MS = 60_000;
export function createHubSwitch(o: { slug: string; hubUrl?: string; ready: boolean; fetcher?: typeof fetch; now?: () => number }): () => Promise<boolean> {
  const now = o.now ?? Date.now;
  let last: { at: number; on: Promise<boolean> } | null = null;
  const ask = async (): Promise<boolean> => {
    if (!o.hubUrl || !o.ready) return false;
    try {
      const r = await (o.fetcher ?? fetch)(beginCustomerSignIn({ slug: o.slug, hubPublicUrl: o.hubUrl }).url, { redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(1500) });
      const to = r.headers.get('location');
      return r.status === 303 && !!to && !new URL(to, o.hubUrl).searchParams.has('error');
    } catch { return false; }
  };
  return () => { if (!last || now() - last.at >= KEEP_MS) last = { at: now(), on: ask() }; return last.on; };
}
