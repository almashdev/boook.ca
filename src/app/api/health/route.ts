import { rpc } from '@/lib/db/repo';
import { APP_VERSION, SCHEMA_HEADER, SCHEMA_MARKER } from '@/lib/schema-marker';

export const dynamic = 'force-dynamic';
// {ok, biz, version, schema, db_schema}: schema below db_schema means "site older than database" (still served);
// schema above db_schema, or no database, fails the deploy check.
export async function GET(): Promise<Response> {
  let db: number | null = null;
  try { db = (await rpc<{ db_schema: number }>('health')).db_schema; } catch { db = null; }
  const ok = db !== null && Number(SCHEMA_MARKER) <= db;
  return Response.json({ ok, biz: 'boook', version: APP_VERSION, schema: SCHEMA_MARKER, db_schema: db === null ? null : String(db).padStart(4, '0') },
    { status: ok ? 200 : 503, headers: { 'cache-control': 'no-store', [SCHEMA_HEADER]: SCHEMA_MARKER } });
}
