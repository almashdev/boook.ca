import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('the privacy page and the store answers name the same AI services for the chat', () => {
  const page = readFileSync('src/app/(site)/privacy/page.tsx', 'utf8');
  const store = JSON.parse(readFileSync('apps/boook-native/store/privacy.json', 'utf8')) as { shared_with_processors: string[] };
  for (const who of ['Cloudflare', 'Anthropic']) {
    assert.match(page, new RegExp(`AI services run by .*${who}`));
    assert.ok(store.shared_with_processors.some((p) => p.startsWith(who) && p.includes('chat')), who);
  }
});
