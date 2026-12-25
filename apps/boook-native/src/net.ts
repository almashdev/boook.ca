// The one fetch every API client uses: a slow answer ends after a while instead of hanging a screen, and the app knows
// when it is offline (the bar at the top of App.tsx). Pure: node --test runs it.
type Listener = (offline: boolean) => void;
let offline = false;
const listeners = new Set<Listener>();
const say = (v: boolean) => { if (v === offline) return; offline = v; for (const l of listeners) l(v); };
export const isOffline = () => offline;
export function onOffline(l: Listener): () => void { listeners.add(l); return () => { listeners.delete(l); }; }

/** Photos may take a while on a weak signal; everything else answers in 25 seconds or counts as no connection. */
export const waitFor = (body: unknown): number => (typeof body === 'string' || body == null ? 25_000 : 180_000);

export async function netFetch(url: string, init: { method?: string; headers?: Record<string, string>; body?: unknown } = {}, f: typeof fetch = fetch): Promise<Response> {
  const stop = new AbortController();
  const t = setTimeout(() => stop.abort(), waitFor(init.body));
  try {
    const r = await f(url, { ...(init as RequestInit), signal: stop.signal });
    say(false);
    return r;
  } catch (e) { say(true); throw e; } finally { clearTimeout(t); }
}
