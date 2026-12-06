import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isService, isSlug, looksLikeBot, partnerUrl, qrAddress } from './cross-sell.ts';
import { qrSvg } from './qr.ts';

test('services and slugs are checked', () => {
  assert.equal(isService('cars'), true); assert.equal(isService('drugs'), false);
  assert.equal(isSlug('king-west-loft'), true); assert.equal(isSlug('../x'), false); assert.equal(isSlug('A'), false);
});
test('the partner address carries the property as the source', () => {
  const u = new URL(partnerUrl('https://partner.example.test/rent?x=1', 'boats', 'king-west-loft'));
  assert.equal(u.searchParams.get('utm_source'), 'boook'); assert.equal(u.searchParams.get('utm_medium'), 'qr');
  assert.equal(u.searchParams.get('utm_campaign'), 'boats'); assert.equal(u.searchParams.get('utm_content'), 'king-west-loft'); assert.equal(u.searchParams.get('x'), '1');
});
test('bots are not counted, browsers are', () => {
  assert.equal(looksLikeBot('Googlebot/2.1'), true); assert.equal(looksLikeBot(null), true);
  assert.equal(looksLikeBot('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'), false);
});
test('the QR code is an svg that carries the short address', () => {
  const svg = qrSvg(qrAddress('https://boook.ca', 'king-west-loft'), { label: 'Scan for cars, boats, tickets and chauffeur' });
  assert.match(svg, /^<svg /); assert.match(svg, /aria-label="Scan for cars/); assert.ok(svg.length > 800);
  assert.equal(qrAddress('https://boook.ca', 'a-b'), 'https://boook.ca/q/a-b');
});
