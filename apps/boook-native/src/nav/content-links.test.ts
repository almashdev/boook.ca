import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveLink } from './content-links.ts';

test('own paths map to native screens, unknown ones to a Page', () => {
  assert.deepEqual(resolveLink('/'), { screen: 'Home' });
  assert.deepEqual(resolveLink('/book/loft-12'), { screen: 'Place', slug: 'loft-12' });
  assert.deepEqual(resolveLink('/account/stays/BK-10001'), { screen: 'Stay', number: 'BK-10001' });
  assert.deepEqual(resolveLink('/account/updates'), { screen: 'Tab', tab: 'Updates' });
  assert.deepEqual(resolveLink('/in/toronto/'), { screen: 'Page', path: '/in/toronto' });
  assert.deepEqual(resolveLink('https://boook.ca/faq?x=1#a'), { screen: 'Page', path: '/faq' });
});
test('outside links stay outside, bad ones are refused', () => {
  assert.deepEqual(resolveLink('tel:+15555550100'), { screen: 'External', url: 'tel:+15555550100' });
  assert.deepEqual(resolveLink('https://maps.example.test/x'), { screen: 'External', url: 'https://maps.example.test/x' });
  for (const bad of ['', null, 'http://evil.test/x', '//evil.test', 'javascript:1', 'faq']) assert.equal(resolveLink(bad as never), null);
});
