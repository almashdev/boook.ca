import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chatPerson } from './chat-person.ts';

test('a signed-in guest writes in the chat as themselves, a visitor as they typed it', () => {
  assert.deepEqual(chatPerson({ name: 'Somebody', email: 'other@example.test' }, { name: 'Rory Points', email: 'rory@example.test' }), { name: 'Rory Points', email: 'rory@example.test' });
  assert.deepEqual(chatPerson({ name: 'Pat', email: '' }, null), { name: 'Pat', email: '' });
});
test('sign out takes the kept chat away, on the site and in the app', () => {
  assert.match(readFileSync('src/server/actions/guest.ts', 'utf8'), /function signOut[\s\S]{0,700}CHAT_COOKIE, value: '', path: '\/', maxAge: 0/);
  assert.match(readFileSync('apps/boook-native/src/nav/person.tsx', 'utf8'), /signOut: async \(\) => \{[^\n]*endChat\(\)/);
});
