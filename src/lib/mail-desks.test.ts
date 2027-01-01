import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ourAddress } from '@almash/kit/mail-in';
import { mailDesks } from './mail-desks.ts';

test('an e-Transfer email to the payment address of Settings is ours, and a stranger is not', () => {
  const mail = (to: string) => ({ headers: { to } }) as unknown as Parameters<typeof ourAddress>[0];
  assert.equal(ourAddress(mail('Pay <pay@boook.example>'), mailDesks('Pay@BOOOK.example')), 'pay@boook.example');
  assert.equal(ourAddress(mail('hello@boook.ca'), mailDesks('')), 'hello@boook.ca');
  assert.equal(ourAddress(mail('pay@boook.example'), mailDesks(null)), null);
});
