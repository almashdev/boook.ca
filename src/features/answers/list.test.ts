import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answerProblems } from '@almash/kit/answers';
import { answerList, type AnswerFacts } from './list.ts';

const site = { name: 'BOOOK', titleSuffix: '' };   // meta() leaves the suffix out of a title that would run over 60
const range = 'From $75 to $950 a day, in the 3 listings here that show a price by the day.';
const full: AnswerFacts = { n: { boatToronto: 34, jetToronto: 5, jetOntario: 76, carToronto: 74, stayToronto: 106, boatOntario: 332, boatMuskoka: 9 }, price: { boatToronto: range, carToronto: range, stayToronto: range, boatOntario: range, jetToronto: range }, fee: { one: 35, low: 15, from: 11 } };

test('ten answers, whole with every figure and with none (almash REQ-152)', () => {
  for (const f of [full, { n: {}, price: {}, fee: null }]) {
    const list = answerList(f);
    assert.equal(list.length, 10);
    assert.deepEqual(answerProblems(site, list), []);
    assert.doesNotMatch(JSON.stringify(list), /undefined|NaN|\$0\b/);
  }
});
test('the owner fee comes from the settings', () => assert.match(JSON.stringify(answerList(full)), /35 percent of the nightly revenue for one property and goes down to 15 percent from 11 properties/));
