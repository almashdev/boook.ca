import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromOwnPage } from './own-page.ts';

test('only a browser on a page of this site counts as our own page', () => {
  const at = (h: Record<string, string>) => fromOwnPage(new Headers(h));
  assert.equal(at({ host: 'boook-web:3000', 'x-forwarded-host': 'boook.ca', origin: 'https://boook.ca' }), true);
  assert.equal(at({ host: 'localhost:3000', origin: 'http://localhost:3000' }), true);
  for (const h of [{ host: 'boook.ca' }, { host: 'boook.ca', origin: 'null' }, { host: 'boook.ca', origin: 'https://boook.ca.example.test' }, { origin: 'https://boook.ca' }]) assert.equal(at(h as Record<string, string>), false);
});
