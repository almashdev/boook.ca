import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { robotsTxt } from '@almash/kit/seo';
import { isCrawler } from '@almash/kit/security';
import { ORIGIN, PRIVATE_PATHS } from './site-seo.ts';

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
test('no page of the sitemap is closed by robots.txt (almash REQ-155: /owner closed /owners too)', () => {
  const closed = [...robotsTxt({ origin: ORIGIN, privatePaths: PRIVATE_PATHS }).matchAll(/^Disallow: (\S+)/gm)].map((m) => new RegExp(`^${m[1]!.replace(/[.+?()[\]{}|\\]/g, '\\$&').replace(/\*/g, '.*')}`));
  const fixed = [...read('../app/sitemap.xml/route.ts').match(/const FIXED = \[(.*?)\]/s)![1]!.matchAll(/'([^']+)'/g)].map((m) => m[1]!);
  assert.ok(fixed.length > 20);
  for (const p of [...fixed, '/answers']) assert.ok(!closed.some((c) => c.test(p)), p);
  for (const p of ['/owner', '/owner/statements', '/admin', '/account/stays']) assert.ok(closed.some((c) => c.test(p)), p);
});
test('a crawler that says so is never held back, whatever its name', () => {
  for (const ua of ['Mozilla/5.0 (compatible; BraveSearchBot/1.0; +https://search.brave.com/help/brave-search-crawler)', 'Mozilla/5.0 (compatible; SeznamBot/4.0)', 'Mozilla/5.0 (compatible; MojeekBot/0.11)']) assert.ok(isCrawler(ua), ua);
  assert.match(read('../proxy.ts'), /crawler: isCrawler\(ua\)/);
});
