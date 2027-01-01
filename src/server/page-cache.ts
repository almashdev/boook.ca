import 'server-only';
import { sharedVersion } from '@almash/kit/db';
import { rpc } from '@/lib/db/repo';
import { keepNewest } from '@/lib/keep-newest';
import { oneRead } from '@/lib/one-read';

// The page cache, three layers, so a crawl of the search pages costs the database almost nothing:
//   1. this process: 30 seconds per key;
//   2. the database's public read cache (app.public_cache): one row per page, stamped with the catalogue signature and
//      dropped the moment a listing, a city switch or a setting changes;
//   3. the last good copy: when the database is busy or down, the previous answer is served instead of an error.
// Only public read models go through here (never anything with a guest's or an owner's details).
const TTL_MS = 30_000, LAST_GOOD_MS = 24 * 3600_000, MAX_KEYS = 600;
const kept = new Map<string, { at: number; seen: number; value: unknown }>();
const running = new Map<string, Promise<unknown>>();
export const cacheStats = { memory: 0, database: 0, built: 0, lastGood: 0 };

export async function cached<T>(key: string, load: () => Promise<T>, o: { database?: boolean } = {}): Promise<T> {
  const e = kept.get(key), now = Date.now(), seen = sharedVersion();
  if (e && e.seen === seen && now - e.at < TTL_MS) { cacheStats.memory++; return e.value as T; }
  try {
    // a page asked for by many at once is read once (almash REQ-152); a save in between starts a read of its own
    return await oneRead(running, `${seen}:${key}`, async () => {
      let value: T | null = null, hit = false;
      if (o.database) { const row = await rpc<{ v: T } | null>('public_cache_get', { p_key: key }); if (row && typeof row === 'object' && 'v' in row) { value = row.v; hit = true; cacheStats.database++; } }
      if (!hit) {
        value = await load(); cacheStats.built++;
        if (o.database) await rpc('public_cache_put', { p_key: key, p_body: { v: value } }).catch(() => undefined);
      }
      keepNewest(kept, key, { at: now, seen, value }, MAX_KEYS);   // bounded: a crawl of the search pages must not fill the server's memory
      return value as T;
    });
  } catch (err) {
    if (e && now - e.at < LAST_GOOD_MS) { cacheStats.lastGood++; return e.value as T; }
    throw err;
  }
}
