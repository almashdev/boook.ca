// The one fetch every API client uses: a slow answer ends after a while instead of hanging a screen, and the app knows
// when it is offline (the bar at the top of App.tsx). Pure: node --test runs it.
type Listener = (offline: boolean) => void;
let offline = false;
const listeners = new Set<Listener>();
const say = (v: boolean) => { if (v === offline) return; offline = v; for (const l of listeners) l(v); };
export const isOffline = () => offline;
export function onOffline(l: Listener): () => void { listeners.add(l); return () => { listeners.delete(l); }; }

type Sent = (url: string, body: unknown) => void;
const sentTo = new Set<Sent>();
/** Told after a write the site took (the widget and the card follow it, src/glance.ts). */
export function onSent(l: Sent): () => void { sentTo.add(l); return () => { sentTo.delete(l); }; }

/** Photos may take a while on a weak signal; everything else answers in 25 seconds or counts as no connection. */
export const waitFor = (body: unknown): number => (typeof body === 'string' || body == null ? 25_000 : 180_000);

export async function netFetch(url: string, init: { method?: string; headers?: Record<string, string>; body?: unknown } = {}, f: typeof fetch = fetch, pause = 1_500): Promise<Response> {
  const stop = new AbortController();
  const t = setTimeout(() => stop.abort(), waitFor(init.body));
  try {
    const ask = () => f(url, { ...(init as RequestInit), signal: stop.signal });
    let r = await ask();
    // the site is starting again (a new release): a read asks once more by itself, a write never does
    if ((init.method ?? 'GET') === 'GET' && [502, 503, 504].includes(r.status)) { await new Promise((ok) => setTimeout(ok, pause)); r = await ask(); }
    say(false);
    if (init.method === 'POST' && r.ok) for (const l of sentTo) l(url, init.body);
    return r;
  } catch (e) { say(true); throw e; } finally { clearTimeout(t); }
}
