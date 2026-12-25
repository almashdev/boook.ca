import assert from 'node:assert/strict';
import test from 'node:test';
import { investorFeed } from '@almash/kit/investor';
import updates from './investor-updates.json' with { type: 'json' };

test('investors read whole sentences in plain words, never release notes', () => {
  const feed = investorFeed(updates);
  assert.equal(feed.length, updates.length);
  for (const u of feed) {
    assert.equal(u.points.length, updates.find((x) => x.id === u.id)!.points.length, `${u.title}: a line is left out by the feed's rules`);
    for (const p of [...u.points]) { assert.match(p, /[.]$/); assert.doesNotMatch(p, /\bkit\b|JSON|sitemap|\/[a-z]+|migration|in progress|…/i); }
  }
});
