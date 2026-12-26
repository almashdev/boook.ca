import 'server-only';
import { DbRefusal, refusal, rpcOverPostgrest } from './postgrest';
import { callSql } from './call-sql';
import type { DbFn, Functions } from './types';

// The one module that talks to the database. Two backends, one call shape:
//   DATA_BACKEND=postgres  the Postgres driver with DATABASE_URL (the server, local, CI; the default)
//   DATA_BACKEND=supabase  PostgREST over fetch with the service role key (where no direct connection exists)
// Every call is a function in schema app that takes and returns JSON (db/migrations).
type Pg = { unsafe(text: string, params?: unknown[]): Promise<Array<{ r: unknown }>> };
let pg: Promise<Pg> | null = null;
function driver(): Promise<Pg> {
  // every session runs on Toronto time, so "today" in the database is the guest's today in the evening too
  pg ??= (async () => {
    const url = process.env.DATABASE_URL;
    if (!url) throw new DbRefusal('The database is not configured.', '');
    const mod = (await import('postgres')) as unknown as { default: (u: string, o: Record<string, unknown>) => Pg };
    return mod.default(url, { max: 5, idle_timeout: 20, connect_timeout: 10, prepare: false, onnotice: () => {}, connection: { TimeZone: 'America/Toronto' } });
  })();
  return pg;
}
const backend = () => ((process.env.DATA_BACKEND ?? '').toLowerCase() === 'supabase' ? 'supabase' : 'postgres');

/** Calls one function of schema app. The name and the argument names are checked against the generated types. */
export async function rpc<T = unknown, F extends DbFn = DbFn>(fn: F, args?: Functions[F]): Promise<T>;
export async function rpc<T = unknown>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  try {
    if (backend() === 'supabase') {
      const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (!url || !key) throw new DbRefusal('The database is not configured.', '');
      return await rpcOverPostgrest<T>({ url, key }, fn, args);
    }
    const { text, params } = callSql(fn, args);
    const rows = await (await driver()).unsafe(text, params);
    return (rows[0]?.r ?? null) as T;
  } catch (e) {
    const r = refusal(e);
    if (!r.shown) console.error(`db ${fn} failed (${r.code || 'no code'})`);
    throw r;
  }
}
export { DbRefusal };
