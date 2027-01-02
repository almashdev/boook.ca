import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GreetingRow } from '@almash/kit/greetings/model';
import { render } from '../../emails/src/templates.ts';
import { greetGuests } from './greetings.ts';

const row = { run_id: 'r', email: 'ann@example.test', name: 'Ann', holiday: 'Thanksgiving', greeting: 'Happy Thanksgiving', message: 'we are thankful for you.', solemn: false, points: 100, offer: {} } as GreetingRow;
test('no holiday greeting is opened without our mailing address or an unsubscribe link, none is sent without room, and late ones are always stopped', async () => {
  const calls: string[] = [];
  const go = (address: string | null, signed: boolean, room: number) => greetGuests({ late: async () => { calls.push('late'); }, ready: async () => ({ address, room }), signed,
    deps: () => ({ open: async () => { calls.push('open'); }, next: async (n) => { calls.push(`next ${n}`); return [row]; }, queue: async () => true }) });
  for (const r of [await go(null, true, 150), await go('100 Example Street', false, 150), await go('100 Example Street', true, 0)]) assert.deepEqual(r, { queued: 0, failed: 0 });
  assert.deepEqual(calls, ['late', 'late', 'late', 'open']);
  assert.deepEqual(await go('100 Example Street', true, 3), { queued: 1, failed: 0 });
  assert.deepEqual(calls.slice(4), ['late', 'open', 'next 3']);
});
test('a greeting names points and a code only when they are there, with our address and one-click unsubscribe', () => {
  const ctx = { origin: 'https://boook.ca', contactEmail: 'hello@boook.ca', unsubscribeUrl: 'https://boook.ca/api/unsubscribe?t=x' };
  const mail = (points: string | null, code: { code: string; saves: string; until: string } | null) => render('holiday_greeting', { subject: 'Lest we forget', hello: 'Hi Ann,', message: 'Today we remember.', points, code, address: '100 Example Street' }, ctx);
  const plain = mail(null, null), gift = mail('100 points', { code: 'EIDGIFT30', saves: '5% off, up to $50', until: 'Mon, Oct 28, 2030' });
  assert.equal(plain.category, 'marketing');
  assert.doesNotMatch(plain.text, /points|code|% off/i);
  for (const w of ['100 points', 'EIDGIFT30', '5% off, up to $50']) assert.ok(gift.text.includes(w));
  const partner = render('holiday_greeting', { subject: 'Happy New Year', hello: 'Hi Ann,', message: 'Thank you for working with us.', points: null, code: null, address: '100 Example Street', partner: true }, ctx);
  assert.match(partner.text, /because we work together/); assert.doesNotMatch(partner.text, /agreed to|Visit boook|points|% off/i);
  for (const m of [plain, gift, partner]) assert.ok(m.text.includes('100 Example Street') && m.html.includes(ctx.unsubscribeUrl));
});
