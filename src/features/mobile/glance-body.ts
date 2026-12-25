// What the app may say about its phone and its card (REQ-120). Pure, so node --test reads it. `who` in a body is never read.
type Body = Record<string, unknown>;
const text = (v: unknown, n: number): string | null => (typeof v === 'string' && v.length > 0 && v.length <= n && !/\s/.test(v) ? v : null);
const hex = (v: unknown): string | null => { const s = text(v, 600); return s && /^[0-9a-f]{20,}$/i.test(s) ? s : null; };
export const readToken = (o: Body): string | null => { const t = text(o.token, 4096); return t && t.length >= 20 ? t : null; };
/** No token: the view is still answered, nothing is kept. */
export const readPhone = (o: Body) => ({
  token: readToken(o), platform: o.platform === 'android' ? 'android' : 'ios', app: /^\d{1,4}(\.\d{1,4}){1,2}$/.test(String(o.app)) ? String(o.app) : null, start: hex(o.start), draws: o.draws !== false
});
export function readCard(o: Body): Body | null {
  const token = readToken(o);
  if (!token) return null;
  if (o.over === 'swiped' || o.over === 'done') return { token, over: o.over };
  const key = text(o.key, 100), activity = text(o.activity, 80);
  return key && /^[a-z][a-z_]{1,23}:[A-Za-z0-9-]{1,64}$/.test(key) && activity ? { token, key, activity, live: hex(o.live) } : null;
}
