import test from 'node:test';
import assert from 'node:assert/strict';
import { phoneChat } from './chat.ts';

const m = (id: number, author: 'guest' | 'staff' | 'system', by: string | null = null) => ({ id, author, body: `words ${id}`, by });
test('the phone gets only what is new, with the common questions under an automatic answer', () => {
  const p = phoneChat({ status: 'open', email: null, messages: [m(1, 'guest'), m(2, 'system')] }, 1, ['Is there parking?']);
  assert.deepEqual(p, { ok: true, status: 'ai', has_contact: false, messages: [{ id: 2, sender: 'ai', body: 'words 2', ui: { choices: ['Is there parking?'] } }] });
});
test('a person in the chat, somebody who waits, and a closed chat', () => {
  const said = [m(1, 'guest'), m(2, 'staff', 'Ada')];
  assert.equal(phoneChat({ status: 'open', email: 'a@example.test', messages: said }, 0, []).status, 'staff');
  assert.equal(phoneChat({ status: 'open', messages: said }, 1, []).messages![0]!.staff, 'Ada');
  assert.equal(phoneChat({ status: 'waiting', messages: said }, 0, []).status, 'waiting');
  assert.equal(phoneChat({ status: 'closed', messages: said }, 0, []).status, 'closed');
  assert.deepEqual(phoneChat({ status: null, messages: [] }, 9, []), { ok: true, status: 'ai', has_contact: false, messages: [] });
});
