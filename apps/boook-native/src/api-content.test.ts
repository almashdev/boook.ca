import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createContentApi } from './api-content.ts';

test('page asks for the path in the query and reads the answer', async () => {
  let url = '';
  const f = async (u: string) => { url = u; return { status: 200, json: async () => ({ ok: true, data: { path: '/about', title: 'About', description: null, blocks: [], truncated: false } }) }; };
  const r = await createContentApi('https://boook.ca/api/m/v1', 1, async () => null, f as never).page('/in/toronto');
  assert.ok(r.ok);
  assert.equal(url, 'https://boook.ca/api/m/v1/content/page?path=%2Fin%2Ftoronto');
});
