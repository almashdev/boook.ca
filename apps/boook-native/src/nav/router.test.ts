import test from 'node:test';
import assert from 'node:assert/strict';
import { flowParams } from './router-params.ts';

test('flow params come from the path and the query', () => {
  assert.deepEqual(flowParams('FlowsOffer', '/offer/abc123?pay=card'), { token: 'abc123', pay: 'card' });
  assert.deepEqual(flowParams('FlowsPlace', 'https://boook.ca/book/loft-1'), { slug: 'loft-1' });
});
