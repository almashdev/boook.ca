// REQ-112: when the card form is the problem the button loads the page again; a declined card or a closed window keeps Pay.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { formAnswer, unconfirmed } from './card-form.ts';

test('every answer of the kit that asks for a reload gives a button that does it', () => {
  // the kit's own words, so a kit that changes them fails here
  const kit = readFileSync('node_modules/@almash/kit/src/payments/airwallex-browser.ts', 'utf8');
  const said = [...kit.matchAll(/(?:error: |NOT_CONFIRMED = |CLOSED = )'([^']+)'/g)].map((m) => m[1]!);
  assert.ok(said.length >= 5, said.join('; '));
  for (const s of said) assert.equal(formAnswer(s).again !== null, /reload/i.test(s), s);
  assert.deepEqual(said.filter((s) => formAnswer(s).tell), ['The payment form did not load. Reload the page: nothing was charged.']);
});

test('a script that did not load is told to staff; a payment that may be charged never says that nothing was', () => {
  assert.deepEqual([formAnswer(null).tell, !!formAnswer(null).again], [true, true]);
  for (const a of [unconfirmed(), formAnswer('We could not confirm the card yet. Wait a moment and reload the page: you are never charged twice.')]) assert.ok(a.again && !/nothing was charged/i.test(a.message) && !a.tell);
  assert.deepEqual(formAnswer(undefined), { message: 'The card was not accepted. Try another card.', again: null, tell: false });
});
