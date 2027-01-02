import test from 'node:test';
import assert from 'node:assert/strict';
import { backToTabs, flowParams } from './router-params.ts';

test('flow params come from the path and the query', () => {
  assert.deepEqual(flowParams('FlowsOffer', '/offer/abc123?pay=card'), { token: 'abc123', pay: 'card' });
  assert.deepEqual(flowParams('FlowsPlace', 'https://boook.ca/book/loft-1'), { slug: 'loft-1' });
});

test('a link that names a tab goes back to the tabs, not to a second copy', () => {
  assert.deepEqual(backToTabs({ routes: [{ name: 'Tabs', state: { routes: [{ name: 'Places' }] } }] }), { screen: 'Places' });
  assert.deepEqual(backToTabs({ routes: [{ name: 'Tabs' }] }), {});
  assert.equal(backToTabs({ routes: [{ name: 'Tabs' }, { name: 'FlowsPlace' }] }), null);
});
