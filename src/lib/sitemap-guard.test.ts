import { test } from 'node:test';
import assert from 'node:assert/strict';
import { busyReason, guarded } from './sitemap-guard.ts';

test('a sitemap that cannot be made names why: timeout, database or error', () => {
  assert.equal(busyReason({ message: 'canceling statement due to statement timeout', code: '57014' }), 'timeout');
  assert.equal(busyReason({ message: 'the database call gave up' }), 'timeout');
  assert.equal(busyReason({ message: 'relation does not exist', code: '42P01' }), 'database');
  assert.equal(busyReason(new TypeError('x is undefined')), 'error');
  assert.equal(busyReason(null), 'error');
});
test('a failing sitemap answers 503 with Retry-After and its reason, a good one passes through', async () => {
  const log = console.error; const lines: string[] = []; console.error = (m: string) => { lines.push(m); };
  try {
    const kept: Array<{ kind: string; path: string; message: string }> = [];
    const bad = await guarded(async () => { throw Object.assign(new Error('statement timeout'), { code: '57014' }); }, '/sitemap.xml', async (r) => { kept.push(r); });
    assert.equal(bad.status, 503); assert.equal(bad.headers.get('retry-after'), '120'); assert.equal(bad.headers.get('x-boook-reason'), 'timeout');
    assert.ok(lines[0]?.includes('GET sitemap /sitemap.xml: timeout'));
    // REQ-148: the failing file is named in the site's errors
    assert.equal(kept[0]?.kind, 'server'); assert.equal(kept[0]?.path, '/sitemap.xml'); assert.ok(kept[0]?.message.includes('timeout'));
  } finally { console.error = log; }
  assert.equal((await guarded(async () => new Response('ok'))).status, 200);
});
