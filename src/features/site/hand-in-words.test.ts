import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handInMissing, stageWords } from './hand-in-words.ts';

const usd = (c: number) => `$${c / 100}`;
test('a partner reads how far each owner is, and the fee once it is earned', () => {
  assert.equal(stageWords({ name: 'Olga', at: '', stage: 'sent', fee_cents: null }, usd), 'With our team');
  assert.equal(stageWords({ name: 'Olga', at: '', stage: 'live', fee_cents: 25000 }, usd), 'First property live. Your fee: $250');
});
test('the app lists what is still needed', () => {
  assert.deepEqual(handInMissing({ name: '', email: '', phone: '', agreed: false }), ["the owner's name", 'a phone number or an email address', 'the tick that the owner agreed']);
  assert.deepEqual(handInMissing({ name: 'Olga', email: '', phone: '555', agreed: true }), []);
});
