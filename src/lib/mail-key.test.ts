import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mailKey } from './mail-key.ts';

test('the copy of a chat answer is kept under its chat, as the inbox looks for it; every other email under its code', () => {
  assert.equal(mailKey('chat_reply_visitor', 'chat_reply:7:9', 'Lou@Example.test'), 'chat_reply:7:9:lou@example.test');
  assert.equal(mailKey('chat_transcript', 'transcript:7', 'lou@example.test'), 'chat_transcript:transcript:7:lou@example.test');
});
