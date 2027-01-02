import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accountPath, checkBank, checkChargeAnswer, checkDelete, checkDates, checkIssue, checkOffline, checkPhone, checkPrices, checkRedeem, checkReview, day, matches, money, monthDays, nextNights, shiftMonth, parseAccountLink, propertyEditable, propertyForm, propertyPayload, qrRuns, redeemRange, staySections, month } from './logic.ts';
import type { Property } from '../../api-account.ts';

const P = (o: Partial<Property> = {}): Property => ({ id: 'i', title: 'Loft', status: 'draft', review: 'draft', review_note: null, slug: 'loft', address: '1 King', description: null, bedrooms: 2, beds: 3, baths: 1.5, max_guests: 4, amenities: ['Wifi', 'Pool'], house_rules: null,
  price_cents: 18000, owner_min_cents: 15000, owner_max_cents: null, blockers: [], min_photos: 5, photos: [], calendar: [], offline: [], agreement: null, ...o });

test('money and dates read as the site writes them', () => {
  assert.equal(money(12345), '$123.45'); assert.equal(money(-500), '-$5.00'); assert.equal(money(null), '$0.00');
  assert.equal(day('2026-11-08'), 'Nov 8, 2026'); assert.equal(month('2026-11-01'), 'November 2026');
  // a moment in the evening is that day in Toronto, though UTC is already on the next one
  assert.equal(day('2027-01-02T01:00:00Z'), 'Jan 1, 2027');
});
test('profile checks', () => {
  assert.equal(checkPhone('416 555 0100').ok, true); assert.equal(checkPhone('12').ok, false); assert.equal(checkPhone('', false).ok, true); assert.equal(checkPhone('').ok, false);
  assert.equal(checkDelete(' Delete ').ok, true); assert.equal(checkDelete('no').ok, false);
});
test('a charge needs a reason when the guest does not agree', () => {
  assert.equal(checkChargeAnswer(true, '').ok, true);
  const r = checkChargeAnswer(false, 'too short'); assert.equal(r.ok, false);
  assert.equal(checkChargeAnswer(false, 'The damage was there when I arrived, see my photos.').ok, true);
});
test('a problem report needs a kind and some words; a review needs stars', () => {
  assert.equal(checkIssue('', 'Wifi is down').ok, false); assert.equal(checkIssue('wifi', 'no').ok, false); assert.equal(checkIssue('wifi', 'Wifi is down').ok, true);
  assert.equal(checkReview(0).ok, false); assert.equal(checkReview(5).ok, true); assert.equal(checkReview(6).ok, false);
});
test('bank details: 3, 5 and 7 to 12 digits', () => {
  const b = { holder: 'Gina Lee', institution_no: '004', transit_no: '12345', account_no: '1234 5678' };
  assert.equal(checkBank(b).ok, true);
  assert.equal(checkBank({ ...b, institution_no: '04' }).ok, false); assert.equal(checkBank({ ...b, transit_no: '1234' }).ok, false); assert.equal(checkBank({ ...b, account_no: '123456' }).ok, false); assert.equal(checkBank({ ...b, holder: '' }).ok, false);
});
test('rewards: whole hundreds from the minimum to the balance', () => {
  const r = { balance: 1250, rules: { points_per_dollar: 1, cents_per_100: 500, min_redeem: 500, code_days: 90, expire_months: 18 } };
  assert.deepEqual(redeemRange(r), { min: 500, max: 1200, step: 100 });
  assert.equal(checkRedeem(700, r).ok, true); assert.equal(checkRedeem(750, r).ok, false); assert.equal(checkRedeem(1300, r).ok, false);
  assert.equal(redeemRange({ ...r, balance: 300 }), null);
  const none = checkRedeem(500, { ...r, balance: 300 }); assert.equal(none.ok, false); if (!none.ok) assert.match(none.error, /From 500 points/);
});
test('dates and offline asks', () => {
  assert.equal(checkDates('2027-03-01', '2027-03-04').ok, true); assert.equal(checkDates('2027-03-04', '2027-03-01').ok, false); assert.equal(checkDates('soon', '').ok, false);
  assert.equal(checkOffline('2027-03-01', '', 'Repairs').ok, true); assert.equal(checkOffline('2027-03-01', '', 'x').ok, false);
});
test('price limits', () => { assert.equal(checkPrices('100', '200').ok, true); assert.equal(checkPrices('', '').ok, true); assert.equal(checkPrices('300', '200').ok, false); assert.equal(checkPrices('abc', '').ok, false); });
test('the property form and what a save sends', () => {
  const f = propertyForm(P());
  assert.deepEqual(f, { title: 'Loft', description: '', bedrooms: '2', beds: '3', baths: '1.5', max_guests: '4', amenities: 'Wifi, Pool', house_rules: '', price: '180', owner_min: '150', owner_max: '' });
  assert.equal(propertyEditable(P({ review: 'changes' })), true); assert.equal(propertyEditable(P({ review: 'submitted' })), false);
  assert.deepEqual(propertyPayload(P({ review: 'submitted' }), { ...f, title: 'Changed' }), { owner_min: '150', owner_max: '' });
  assert.equal(propertyPayload(P(), f).title, 'Loft');
});
test('stay sections follow the status', () => {
  assert.deepEqual(staySections('offered', { more: true, ops: true, checkin: false }), { offer: true, checkin: false, messages: true, secondContact: true, cancel: true, visits: false });
  assert.equal(staySections('completed', { more: true, ops: true, checkin: false }).cancel, false);
  assert.equal(staySections('confirmed', { more: false, ops: false, checkin: true }).checkin, true);
  assert.equal(staySections('requested', { more: true, ops: true, checkin: false }).messages, true);
  assert.equal(staySections('declined', { more: true, ops: true, checkin: false }).messages, false);
});
test('search narrows a list', () => { assert.deepEqual(matches([{ t: 'Loft' }, { t: 'Cabin' }], ' lo', (r) => r.t), [{ t: 'Loft' }]); assert.equal(matches([1, 2], '', String).length, 2); });
test('QR rows become runs', () => { assert.deepEqual(qrRuns(['110', '011']), [{ y: 0, x: 0, w: 2 }, { y: 1, x: 1, w: 2 }]); assert.deepEqual(qrRuns(['000']), []); });
test('links open the right screen', () => {
  const id = '11111111-1111-4111-8111-111111111111', tok = 'A'.repeat(43), key = 'f'.repeat(64);
  assert.deepEqual(parseAccountLink('https://boook.ca/account/stays/BK-10001'), { portal: 'guest', screen: 'stay', number: 'BK-10001' });
  assert.deepEqual(parseAccountLink('boook://account/rewards'), { portal: 'guest', screen: 'rewards' });
  assert.deepEqual(parseAccountLink(`https://boook.ca/owner/properties/${id}/sign`), { portal: 'owner', screen: 'sign', id });
  assert.deepEqual(parseAccountLink('https://boook.ca/owner/properties/new'), { portal: 'owner', screen: 'new' });
  assert.deepEqual(parseAccountLink(`https://boook.ca/investor/in/${tok}`), { portal: 'investor', screen: 'link', token: tok });
  assert.deepEqual(parseAccountLink(`https://boook.ca/partners/portal/${id}/${key}`), { portal: 'partner', id, key });
  assert.equal(parseAccountLink('https://boook.ca/account/stays/nope'), null); assert.equal(parseAccountLink('https://boook.ca/book/x'), null);
});
test('a screen and its address are each other', () => {
  const id = '11111111-2222-4333-8444-555555555555';
  for (const t of [{ portal: 'guest', screen: 'stays' }, { portal: 'guest', screen: 'stay', number: 'BK-10001' }, { portal: 'guest', screen: 'rewards' }, { portal: 'owner', screen: 'home' }, { portal: 'owner', screen: 'statement', id }, { portal: 'owner', screen: 'property', id },
    { portal: 'owner', screen: 'sign', id }, { portal: 'owner', screen: 'new' }, { portal: 'owner', screen: 'payouts' }, { portal: 'investor', screen: 'documents' }, { portal: 'partner', id, key: 'c'.repeat(64) }] as const) assert.deepEqual(parseAccountLink(accountPath(t)), t);
});
import { answerWords, stayIcs, tipAmount } from './logic.ts';
test('the calendar file has dates only', () => {
  const ics = stayIcs({ number: 'BK-10001', check_in: '2027-01-05', check_out: '2027-01-08', listing: { title: 'Loft, King St', location: 'Toronto' } });
  assert.match(ics, /DTSTART;VALUE=DATE:20270105/); assert.match(ics, /DTEND;VALUE=DATE:20270108/); assert.match(ics, /SUMMARY:Stay at Loft\\, King St/); assert.ok(!/code|address/i.test(ics));
});
test('charge answer words and tips', () => {
  assert.match(answerWords({ status: 'proposed', answered_at: '2027-01-01T00:00:00Z', decided_at: null, created_at: '', answer_by: null, collected_cents: 0 }), /Your answer is in/);
  assert.match(answerWords({ status: 'proposed', answered_at: null, decided_at: null, created_at: '2027-01-01T12:00:00Z', answer_by: '2027-01-10T12:00:00Z', collected_cents: 0 }), /You can answer until/);
  assert.match(answerWords({ status: 'captured', answered_at: null, decided_at: '2027-01-02T12:00:00Z', created_at: '', answer_by: null, collected_cents: 5000 }), /\$50.00 from your deposit hold/);
  assert.equal(tipAmount(20000, 15), 3000);
});
import { fileSize, longDate, shownKinds, versionLine } from './logic.ts';
test('investor words', () => {
  assert.equal(longDate('2026-11-24T10:00:00Z'), 'November 24, 2026'); assert.equal(longDate(null), '');
  assert.equal(versionLine({ version: 2, updated_on: '2026-11-24' }), 'Version 2, updated November 24, 2026');
  assert.equal(fileSize(2 * 1024 * 1024), '2.0 MB'); assert.equal(fileSize(500), '1 KB'); assert.equal(fileSize(null), '');
  assert.deepEqual(shownKinds([{ items: [] }, { items: [1] }]), [{ items: [1] }]);
});

test('more nights and the month grid', () => {
  const n = nextNights('2027-01-30', '2027-02-02');
  assert.deepEqual(n.map(([d]) => d), ['2027-01-31', '2027-02-01', '2027-02-02']);
  assert.match(n[1]![1], /Feb 1.*\(\+2\)/);
  const g = monthDays('2027-01'); assert.equal(g.indexOf('2027-01-01'), 5); assert.equal(g.at(-1), '2027-01-31');
  assert.equal(shiftMonth('2027-01', -1), '2026-12'); assert.equal(month('2026-12'), month('2026-12-01'));
});
