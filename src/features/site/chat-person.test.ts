import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { chatPerson } from './chat-person.ts';

test('a signed-in guest writes in the chat as themselves, a visitor as they typed it', () => {
  assert.deepEqual(chatPerson({ name: 'Somebody', email: 'other@example.test' }, { name: 'Rory Points', email: 'rory@example.test' }), { name: 'Rory Points', email: 'rory@example.test' });
  assert.deepEqual(chatPerson({ name: 'Pat', email: '' }, null), { name: 'Pat', email: '' });
});
test('sign out takes the kept chat away, on the site and in the app', () => {
  assert.match(readFileSync('src/server/actions/guest.ts', 'utf8'), /function signOut[\s\S]{0,700}CHAT_COOKIE, value: '', path: '\/', maxAge: 0/);
  assert.match(readFileSync('src/server/actions/guest.ts', 'utf8'), /function deleteAccount[\s\S]{0,500}\[GUEST_COOKIE, CHAT_COOKIE\]/);
  // every way a session ends in the app goes through setToken: sign out, run out, deleted, another person
  assert.match(readFileSync('apps/boook-native/src/session.ts', 'utf8'), /was !== t\) \{[^}]*endChat\(\)/);
});
test('every read of a chat says who reads, and every sign-in notes its device', () => {
  const files = (readdirSync('src', { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !f.includes('.test.') && !f.endsWith('db/types.ts')).map((f) => [f, readFileSync(`src/${f}`, 'utf8')] as const);
  for (const [f, t] of files) assert.doesNotMatch(t, /readChat\((?:[^(),]|\([^()]*\))*\)/, f);
  for (const [f, t] of files) if (/rpc<[^(]*\('(account_link_use|supply_claim_save|supply_claim_use)'/.test(t)) assert.match(t, /(browserSeen|phoneSeen)\(r\.session/, f);
});
test('the list of jobs goes with a full minute only, never with one job run by hand', () => {
  assert.match(readFileSync('src/app/api/tick/route.ts', 'utf8'), /\.\.\.\(only \? \[\] : \[\{ plan: JOBS\.map/);
});
