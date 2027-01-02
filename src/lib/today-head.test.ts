import { test } from 'node:test';
import assert from 'node:assert/strict';
import { todoWords } from './today-head.ts';

const list = (urgent: number, other: number) => [...Array<number>(urgent).fill(1), ...Array<number>(other).fill(2)];
test('Today says "30 or more" when the To-do read is full', () => {
  assert.deepEqual(todoWords(list(26, 4), 0), { lead: '30 or more To-dos need you, most urgent first.', note: '30 or more, 26 first' });
  assert.deepEqual(todoWords(list(30, 0), 0).note, '30 or more');
  assert.deepEqual(todoWords(list(0, 30), 0).note, '30 or more');
});
test('Today counts a short list exactly, and never says all clear while something waits', () => {
  assert.deepEqual(todoWords(list(1, 0), 0), { lead: '1 To-do needs you, most urgent first.', note: '1 to do first' });
  assert.deepEqual(todoWords(list(0, 29), 0), { lead: '29 To-dos need you, most urgent first.', note: undefined });
  assert.equal(todoWords([], 2).lead, 'No To-dos for you. New requests or leads are waiting below.');
  assert.equal(todoWords([], 0).lead, 'All clear. Nothing is waiting on you.');
});
