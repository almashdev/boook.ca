import test from 'node:test';
import assert from 'node:assert/strict';
import { Outbox, type Store } from '@almash/kit/uploads';
import { bugGroup, bugQueue } from '@almash/kit/src/bug-report/queue.ts';
import { namedBox } from './named-box.ts';

const store = { claim: async () => [], put: async () => {}, del: async () => {}, wipe: async () => {} } as unknown as Store;

test('a bug report in the queue carries whose it is, and its form still finds it', async () => {
  let who = 'one'; const saves: unknown[] = [];
  const box = new Outbox({ senders: { 'bug-shot': async () => ({ shot: { path: 'x' } }) }, finishers: { 'bug-report': async (args) => { saves.push(args); } } }, { store });
  const mine = namedBox(box, (g) => `staff.${who}.${g}`, (group, body) => ({ group, body })), group = bugGroup('11111111-2222-4333-8444-555555555555');
  box.setUser('this-phone');
  assert.equal(bugQueue(mine), mine, 'the kit form takes it');
  assert.ok(mine.add, 'the rest of the queue is there');
  mine.finishWhenSent({ group, kind: 'bug-report', args: { happened: 'It broke', group: 'k' }, label: 'Your bug report', href: '/staff/bug-reports' });
  assert.deepEqual([...box.finishes].map((f) => f.group), [`staff.one.${group}`]);
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(saves, [{ group: `staff.one.${group}`, body: { happened: 'It broke', group: 'k' } }]);
  who = 'two';
  assert.equal(mine.group(group).length, 0, 'the next person does not see it');
  assert.equal(mine.group, mine.group);
});
