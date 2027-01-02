import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answerEach } from '@almash/kit/chat';
import { ASK_PERSON, chatAnswer, chatFaqs, forPerson, notAgain, QUICK, turnsOf, type ChatFacts } from './chat-answers.ts';

const f: ChatFacts = { checkIn: '16:00', checkOut: '11:00', tiers: [{ days_before: 14, refund_pct: 100 }, { days_before: 7, refund_pct: 50 }, { days_before: 0, refund_pct: 0 }], feeTiers: [{ from: 1, to: 1, pct: 35 }, { from: 11, to: null, pct: 15 }] };
const place = { title: 'Harbour Loft', price_cents: 20000, price_unit: 'night', max_guests: 4, category: 'property', is_sample: false, check_in_time: '15:00', check_out_time: null, amenities: ['wifi', 'parking'], house_rules: 'No smoking. Small dogs are welcome.', cleaning_fee_cents: 9000 };

test('every chip has an answer from the settings', () => { for (const q of QUICK) assert.ok(chatAnswer(q, f), q); });
test('figures come from the settings and the place, never from the words', () => {
  assert.match(chatAnswer('what time is check in?', f)!, /from 4:00 p\.m\. and check-out is by 11:00 a\.m\. A few/);
  assert.match(chatAnswer('What time can I arrive?', { ...f, place })!, /Harbour Loft is from 3:00 p\.m\./);
  assert.match(chatAnswer('Can I cancel?', f)!, /a full refund when you cancel 14 days or more before check-in and 50% back when you cancel 7 days/);
  assert.match(chatAnswer('how much is it', { ...f, place })!, /from \$200 per night, plus a cleaning fee of \$90/);
  assert.match(chatAnswer('Do you manage my condo?', f)!, /35% .* 15% for 11 or more/);
  assert.equal(chatAnswer('Are dogs ok?', { ...f, place }), 'The house rules of Harbour Loft say: Small dogs are welcome.');
  assert.match(chatAnswer('is there parking', { ...f, place })!, /has parking/);
});
test('somebody who looks for a place hears where to search, not what an owner pays', () => {
  const a = chatAnswer('Hi, this is a test by our own team. Do you have a place near Union Station for 4 people next weekend, and is parking included?', f)!;
  assert.match(a, /boook\.ca\/book/); assert.match(a, /parking filter/); assert.doesNotMatch(a, /35%/);
  assert.match(chatAnswer('Do you have a condo available this weekend?', { ...f, place })!, /up to 4 guests/);
  assert.match(chatAnswer('I own a condo downtown', f)!, /35%/); assert.match(chatAnswer('I want to list my house', f)!, /35%/);
});
test('a fact we do not have goes to a person', () => {
  assert.equal(chatAnswer('Are dogs ok?', { ...f, place: { ...place, house_rules: null } }), null);
  assert.equal(chatAnswer('Parking?', { ...f, place: { ...place, amenities: [], house_rules: null } }), null);
});
test('a problem, a refund, a stay in progress or a wish for a person goes to a person', () => {
  for (const q of [ASK_PERSON, 'I want a refund for the deposit', 'I am locked out and check-in was at 4', 'What is the price of my booking BK-10001?', 'the parking gate is not working', 'Is the piano tuned?', '']) assert.equal(chatAnswer(q, f), null, q);
});
test('a form about one topic has a plain code answer, a problem never does (REQ-142)', () => {
  const said = (t: string) => forPerson(t) ? [] : chatFaqs(f).filter((x) => x.test.test(t)).map((x) => x.reply());
  assert.match(said('Is there a deposit?')[0]!, /deposit is held/);
  assert.equal(said('It is an emergency, is there a deposit?').length, 0);
});
test('a place to do something else is not a search for a stay (live try of Dec 26)', () => {
  assert.equal(chatAnswer('is there a place to charge an electric car near your stays?', f), null);
  assert.match(String(chatAnswer('is there a place to stay near downtown?', f)), /Book page/);
  assert.match(String(chatAnswer('do you have a place for four people in Toronto?', f)), /Book page/);
});
test('a message with two questions: the answer we have, and what is still open (live try of Jan 1)', async () => {
  const one = (q: string) => chatAnswer(q, f);
  const r = await answerEach('We are two families with a dog and a baby coming to Toronto in February. Which place would you suggest, and can we get in before noon?', one);
  assert.equal(r.reply, null); assert.equal(r.open.length, 2);
  const p = await answerEach('Can we bring a dog, and is the piano tuned?', one);
  assert.match(p.reply!, /house rules/); assert.deepEqual(p.open, ['is the piano tuned?']);
  const both = await answerEach('Is there parking, and can I cancel?', one);
  assert.match(both.reply!, /parking filter[^]*full refund/); assert.deepEqual(both.open, []);
});
test('REQ-150: a question asked again does not get the same answer', () => {
  const a = chatAnswer('Can I cancel?', f)!, said = turnsOf([{ author: 'guest', body: 'Can I cancel?' }, { author: 'system', body: a }]);
  assert.equal(notAgain(said, a), null);
  assert.equal(notAgain(turnsOf([{ author: 'guest', body: 'hi' }]), a), a);
  assert.equal(notAgain([...said, ...turnsOf([{ author: 'system', body: 'Check-in is from 4:00 p.m.' }])], a), a);
});
