import { DbRefusal } from './postgrest.ts';
import { ARRAY_ARGS } from './types.ts';

const isJson = (v: unknown) => v !== null && typeof v === 'object' && !(v instanceof Date);
const quoted = (v: unknown): string => (v === null || v === undefined ? 'NULL' : `"${String(v).replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`);
/** A list for a Postgres array argument: {"a","b"}. */
const pgList = (v: unknown[]): string => `{${v.map(quoted).join(',')}}`;

/** `select app.fn(a => $1, b => $2::jsonb) as r`: objects and lists travel as JSON, as PostgREST sends them. A list for an argument
 *  that is text[] or uuid[] travels as a Postgres array: jsonb never becomes one, and Postgres says "function does not exist". */
export function callSql(fn: string, args: Record<string, unknown>): { text: string; params: unknown[] } {
  if (!/^[a-z_][a-z0-9_]*$/.test(fn)) throw new DbRefusal('Bad function name.', '');
  const keys = Object.keys(args);
  const isList = (k: string) => Array.isArray(args[k]) && ARRAY_ARGS.has(`${fn}.${k}`);
  for (const k of keys) if (!/^[a-z_][a-z0-9_]*$/.test(k)) throw new DbRefusal('Bad argument name.', '');
  return { text: `select app.${fn}(${keys.map((k, i) => `${k} => $${i + 1}${!isList(k) && isJson(args[k]) ? '::text::jsonb' : ''}`).join(', ')}) as r`,
    params: keys.map((k) => (isList(k) ? pgList(args[k] as unknown[]) : isJson(args[k]) ? JSON.stringify(args[k]) : args[k])) };
}
