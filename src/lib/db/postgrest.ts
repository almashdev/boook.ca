// The database over PostgREST (self-hosted Supabase, schema "app" exposed, service role key): the second backend.
// Pure: it builds the request and reads the answer; the caller hands in fetch. Every database call in this app is one
// function that takes and returns JSON, so the same call works here and over the Postgres driver.

import { REFUSED_DIGEST } from './refused.ts';
import { datesInWords } from '../clock.ts';
import { LOOK_ONLY } from '../look.ts';

/** Messages the database wrote for people (raise exception in a migration). Anything else is not shown. */
const SHOWN = new Set(['P0001', 'P0429', 'P0409']);
/** Codes that Postgres raises too. Its own words start with a small letter ("cannot extract elements from an object"), ours never do. */
const SHARED = new Set(['42501', '42883', '22023', '23505', 'P0002']);
const forPeople = (message: string, code: string): boolean =>
  SHOWN.has(code) || (SHARED.has(code) && /^[A-Z]/.test(message) && !/^Unknown (read|action|Guide me operation)\b/.test(message));
export const GENERIC = 'Something went wrong on our side. Please try again in a moment.';

export class DbRefusal extends Error {
  readonly code: string;
  /** true when the message was written for the person and may be shown */
  readonly shown: boolean;
  /** true when the same request can go through later (no connection, a busy database, a rate limit); false when a rule said no */
  readonly later: boolean;
  /** set for a role refusal: Next keeps it, so the portal's error panel says "not for you" instead of "it broke" */
  readonly digest?: string;
  constructor(message: string, code: string) {
    if (code === '25006') { message = LOOK_ONLY; code = 'P0001'; }   // a change asked for during a look (0290)
    const shown = forPeople(message, code);
    super(shown ? datesInWords(message) : GENERIC); // a day in a refusal is written "Jan 6, 2027", never 2027-01-06
    this.name = 'DbRefusal'; this.code = code; this.shown = shown; this.later = code === 'P0429' || (!shown && !/^(22|23|P0|42501)/.test(code));
    if (code === '42501') this.digest = REFUSED_DIGEST;
  }
}
export const refusal = (e: unknown): DbRefusal => {
  if (e instanceof DbRefusal) return e;
  const o = (e ?? {}) as { code?: unknown; message?: unknown };
  return new DbRefusal(String(o.message ?? ''), typeof o.code === 'string' ? o.code : '');
};
/** HTTP status for a refusal answered from an API route. */
export const refusalStatus = (r: DbRefusal): number => (r.code === 'P0429' ? 429 : r.code === 'P0409' ? 409 : r.code === '42501' ? 403 : r.shown ? 400 : 503);

export interface PostgrestConfig { url: string; key: string; schema?: string }
export function rpcRequest(c: PostgrestConfig, fn: string, args: Record<string, unknown>): { url: string; init: RequestInit } {
  if (!/^[a-z_][a-z0-9_]*$/.test(fn)) throw new Error('Bad function name.');
  return {
    url: `${c.url.replace(/\/$/, '')}/rest/v1/rpc/${fn}`,
    init: {
      method: 'POST', cache: 'no-store',
      headers: { apikey: c.key, authorization: `Bearer ${c.key}`, 'content-type': 'application/json', 'content-profile': c.schema ?? 'app', 'accept-profile': c.schema ?? 'app' },
      body: JSON.stringify(args)
    }
  };
}
export async function rpcOverPostgrest<T>(c: PostgrestConfig, fn: string, args: Record<string, unknown>, fetcher: typeof fetch = fetch): Promise<T> {
  const { url, init } = rpcRequest(c, fn, args);
  const r = await fetcher(url, { ...init, signal: AbortSignal.timeout(10_000) });
  if (r.status === 204) return null as T;
  const body = (await r.json().catch(() => null)) as unknown;
  if (!r.ok) { const b = (body ?? {}) as { code?: string; message?: string }; throw new DbRefusal(b.message ?? `database answered ${r.status}`, b.code ?? ''); }
  return body as T;
}
