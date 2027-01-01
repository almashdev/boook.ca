// A fee or a hold is named in an email only when it is really there, and a day stands beside its time (REQ-150).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { render } from './templates.ts';

const ctx = { origin: 'https://boook.ca', contactEmail: 'hello@boook.ca', replyPromise: 'We reply every day', unsubscribeUrl: null };
const stay = { name: 'Gina Guest', number: 'BK-10001', listing: 'Test Loft', checkIn: '2027-01-02', checkOut: '2027-01-05', guests: 2, amount: '$50.00', total: '$804.40', url: '/account/stays/BK-10001#charges', inTime: '16:00', outTime: '11:00' };
const text = (code: 'late_check_out_fee' | 'stay_offer_sent', d: object) => render(code, { ...stay, ...d } as never, ctx as never).text;

test('the late check-out fee: proposed, and the deposit hold named only when there is one', () => {
  const held = text('late_check_out_fee', { held: true }), none = text('late_check_out_fee', { held: false });
  for (const t of [held, none]) assert.match(t, /Nothing is taken yet/);
  assert.match(held, /comes out of the damage deposit hold on your card/);
  assert.doesNotMatch(none, /comes out of the damage deposit/);
  assert.match(none, /There is no deposit hold on your card/);
  assert.match(none, /https:\/\/boook\.ca\/account\/stays\/BK-10001#charges/);
});
test('an offer says from when and until when, beside the days', () => {
  const t = text('stay_offer_sent', { url: '/offer/abc' });
  assert.match(t, /Jan 2, 2027, from 4:00 p\.m\./);
  assert.match(t, /Jan 5, 2027, by 11:00 a\.m\./);
  assert.doesNotMatch(text('stay_offer_sent', { url: '/offer/abc', inTime: null, outTime: null }), /, from |, by 11/);
});
test('every address in these notices has a page', () => {
  for (const p of ['src/app/(site)/account/(skeleton)/profile/page.tsx', 'src/app/(site)/account/stays/[number]/page.tsx', 'src/app/staff/requests/[id]/page.tsx'])
    assert.ok(existsSync(new URL(`../../${p}`, import.meta.url)), p);
});
