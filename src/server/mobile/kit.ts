import 'server-only';
import type { MobileAnswer } from '@/features/mobile/contract';
import { MOBILE_API_VERSION } from '@/features/mobile/contract';

// Shared helpers for every mobile handler file (src/server/mobile/<slice>.ts).
const MAX_BODY = 16 * 1024;
export const json = <T,>(a: MobileAnswer<T>, status = 200) => Response.json(a, { status, headers: { 'cache-control': 'no-store', 'x-boook-mobile-api': String(MOBILE_API_VERSION) } });
export const fail = (code: Extract<MobileAnswer<never>, { ok: false }>['code'], error: string, status: number) => json({ ok: false, code, error }, status);
export async function body(req: Request): Promise<Record<string, unknown>> {
  const len = Number(req.headers.get('content-length') ?? '0');
  if (len > MAX_BODY) throw new RangeError('too big');
  const t = await req.text();
  if (t.length > MAX_BODY) throw new RangeError('too big');
  return parseBody(t);
}
/** A JSON object from a body string already read (the attested forms keep the exact string). */
export function parseBody(t: string): Record<string, unknown> {
  const v: unknown = t ? JSON.parse(t) : {};
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

export type Me = { id: string; name: string | null; email: string; phone: string | null; kind: string };
export type Ctx = { req: Request; url: URL; id: string | null; me: Me | null; session: string | null; ip: string | null };
export type Handler = (c: Ctx) => Promise<Response>;
export const S = (c: Ctx) => ({ p_session: c.session! });
