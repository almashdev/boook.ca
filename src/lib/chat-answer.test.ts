import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answerGoes } from './chat-answer.ts';

test('the reply box never promises an email that cannot arrive', () => {
  assert.match(answerGoes({ booking: null, email: null, mail_ok: true }), /no email/);
  assert.match(answerGoes({ booking: null, email: 'a@example.test', mail_ok: false }), /bounced/);
  assert.match(answerGoes({ booking: {}, email: null, mail_ok: true }), /stay page and by email/);
  assert.match(answerGoes({ booking: null, email: 'a@example.test', mail_ok: true }), /by email when they have left/);
});
