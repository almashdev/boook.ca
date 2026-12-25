import { test } from 'node:test';
import assert from 'node:assert/strict';
import { twinOf } from './twins.ts';

test('the page with real businesses or listings that answers the same words', () => {
  assert.equal(twinOf('/boats/jet-ski'), '/find/jet-skis');
  assert.equal(twinOf('/boats/jet-ski/in/canada-ontario'), '/find/jet-skis/on');
  assert.equal(twinOf('/boats/jet-ski/in/canada-ontario-toronto'), '/find/jet-skis/on/toronto');
  assert.equal(twinOf('/stays/loft/in/canada-ontario-toronto'), '/rentals/loft/toronto');
  assert.equal(twinOf('/stays/loft/any-size/monthly/in/canada-ontario-toronto'), '/rentals/loft/monthly/toronto');
});
test('a narrower or a national page has its own words and no twin', () => {
  for (const p of ['/stays/loft', '/stays/loft/2-bedroom/in/canada-ontario-toronto', '/boats/pontoon/in/canada-ontario-toronto', '/boats/jet-ski/half-day/in/canada-ontario-toronto', '/boats/jet-ski/in/nowhere', '/chauffeur/airport-transfer/in/canada-ontario-toronto']) assert.equal(twinOf(p), null, p);
});
