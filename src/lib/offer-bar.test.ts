import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

// Every page a search engine is offered shows the list of what Boook offers (almash REQ-012, REQ-043, REQ-070). A new page
// under app/(site) either shows it (itself, or through one of the shells below) or is named here with the reason.
const SRC = new URL('../', import.meta.url);
const read = (p: string): string => readFileSync(new URL(p, SRC), 'utf8');
const SHELLS: Record<string, string> = { GridView: 'features/seo/GridPage.tsx', HubView: 'features/seo/GridPage.tsx', PlacePage: 'features/seo/PlacePage.tsx', ContentPage: 'features/site/pages/ContentPage.tsx', FindShell: 'features/supply/ui.tsx' };
/** Private pages, one-time links, moved addresses and /pick, which is itself the list of kinds. */
const WITHOUT = /^(account|owner|claim|offer|sign|my-request|pay|manage|tickets|q|unsubscribe|saved|link-expired|account-email|call|invoice|pick|partners\/portal)(\/|$)/;

test('each shell draws the bar', () => {
  for (const [name, file] of Object.entries(SHELLS)) assert.match(read(file), /<KindBar[ /]/, name);
});
test('every public page shows the list of what Boook offers', () => {
  const pages = readdirSync(new URL('app/(site)/', SRC), { recursive: true, encoding: 'utf8' }).filter((f) => /(^|\/)page\.tsx$/.test(f) && !WITHOUT.test(f));
  assert.ok(pages.length > 30);
  for (const f of pages) {
    const s = read(`app/(site)/${f}`);
    assert.ok(/<KindBar[ /]/.test(s) || Object.keys(SHELLS).some((n) => new RegExp(`<${n}\\b`).test(s)), `${f} has no list of what Boook offers`);
  }
});
