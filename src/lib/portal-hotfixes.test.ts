import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

test('sql errors in deploy and CI logs: the value part is hidden, the rest is kept', () => {
  const mask = (t: string) => execFileSync('sed', ['-E', '-f', 'scripts/mask-sql-errors.sed'], { input: t, encoding: 'utf8' });
  const a = mask('ERROR:  malformed record literal: "(abc,def@x.ca)"\nDETAIL:  Key (email)=(a@b.ca) already exists.\nDETAIL:  Failing row contains (1, secret).\n');
  assert.ok(a.includes('malformed record literal: (value hidden'));
  assert.ok(!/a@b\.ca|secret|abc,def/.test(a));
  assert.ok(a.includes('ERROR:  malformed record'));
  const b = mask('psql:db/migrations/0001_platform.sql:9: DETAIL:  Key (id)=(5) already exists.\n');
  assert.ok(!b.includes('(5)') && b.includes('psql:db/migrations/0001_platform.sql:9: DETAIL:'));
});
// (owner: "you can fit more than 2 buttons side by side on the top dash")
test('the Today tiles show three a row on a phone', () => {
  assert.match(readFileSync('src/app/staff/page.tsx', 'utf8'), /<TodayHero /);
  assert.match(readFileSync('node_modules/@almash/kit/src/ui/today.css', 'utf8'), /\.today-hero__tiles \{[^}]*repeat\(3, /);
});
