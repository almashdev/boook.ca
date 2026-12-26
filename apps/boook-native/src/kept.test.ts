import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KEEP, STRIP } from './kept.ts';

const kept = (p: string) => KEEP.some((k) => k.test(p));
test('my stays, my places and what is on offer stay on the phone', () => {
  for (const p of ['/me', '/stays', '/stays/BK-10001', '/stays/BK-10001/more', '/book', '/book?type=car&page=2', '/book/loft-1', '/content/page?path=%2Fabout', '/owner', '/owner/properties/1f']) assert.ok(kept(p), p);
});
test('money, keys, the way in, other people and the team do not', () => {
  for (const p of ['/owed', '/updates', '/saved?ids=1', '/book/loft-1/quote?from=1', '/stays/BK-10001/house-guide', '/stays/BK-10001/receipt', '/stays/BK-10001/agreement', '/account/export', '/account/rewards', '/offers/abc', '/requests/abc', '/agreements/abc', '/evidence/1',
    '/owner/stays', '/owner/payouts', '/owner/statements', '/owner/documents', '/owner/performance', '/owner/properties/1f/calendar', '/owner/properties/1f/house-guide', '/investor', '/partner/1', '/staff', '/staff/me', '/admin/listings', '/attest/challenge?purpose=form', '/voice']) assert.ok(!kept(p), p);
  for (const k of ['checkin', 'offer', 'offer_token', 'payments', 'plan', 'upcoming', 'month_cents', 'coming_cents', 'paid_year_cents', 'secondary_contact']) assert.ok(STRIP.test(k), k);
});
