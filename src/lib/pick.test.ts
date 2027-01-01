import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pickedHref, readPick } from './pick.ts';

test('the address of a pick is cleaned, and its days go to the page of the listing', () => {
  const today = '2027-06-01', ok = readPick({ kind: 'cottage', where: 'ON', from: '2027-06-10', to: '2027-06-12', guests: '4' }, today);
  assert.deepEqual(ok, { kind: 'cottage', where: 'ON', from: '2027-06-10', to: '2027-06-12', guests: '4' });
  assert.deepEqual(readPick({ kind: '<b>', where: 'constructor', from: '2027-05-10', to: '2027-06-12', guests: '0' }, today), { kind: '', where: 'near', from: '', to: '', guests: '2' });
  assert.deepEqual(readPick({ kind: ['boat', 'x'], from: '2027-06-10', to: '2027-06-09' }, today), { kind: 'boat', where: 'near', from: '2027-06-10', to: '', guests: '2' });
  assert.equal(pickedHref('dock-boats', 'i1', ok), '/find/b/dock-boats?pick=cottage&item=i1&from=2027-06-10&to=2027-06-12&guests=4');
});
