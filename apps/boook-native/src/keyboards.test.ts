import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// An iPhone's number-pad has digits only: no point for 12.50, no colon for 08:00, no dash for a date.
test('an amount has a point on its keyboard, and a time or a date is no digits-only field', () => {
  const src = new URL('.', import.meta.url).pathname;
  const fields = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx'))
    .flatMap((f) => readFileSync(join(src, f), 'utf8').split(/<Field\b/).slice(1).map((s) => ({ f, s: s.split('/>')[0]! })));
  assert.ok(fields.length > 60, 'the fields are read');
  for (const { f, s } of fields) {
    const label = /label=(?:"([^"]*)"|\{([^}]*)\})/.exec(s)?.slice(1).find(Boolean) ?? '', pad = /keyboardType="([^"]+)"/.exec(s)?.[1];
    if (/\(\$|\b(amount|price|cost)\b/i.test(label) && pad) assert.equal(pad, 'decimal-pad', `${f}: ${label}`);
    if (/\b(time|date)\b/i.test(label)) assert.ok(pad !== 'number-pad' && pad !== 'decimal-pad', `${f}: ${label}`);
  }
});

test('a tap works the first time while the keyboard is up', () => {
  const src = new URL('.', import.meta.url).pathname;
  for (const f of readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((x) => x.endsWith('.tsx')))
    for (const tag of readFileSync(join(src, f), 'utf8').match(/<(ScrollView|FlatList|SectionList)[ <][^\n]*/g) ?? []) assert.match(tag, /keyboardShouldPersistTaps="handled"/, f);
});

test('the field of an amount turns a typed comma into a point', () => {
  const ui = readFileSync(new URL('./ui.tsx', import.meta.url).pathname, 'utf8');
  assert.match(ui, /keyboardType === 'decimal-pad' && given\.onChangeText \? \{ \.\.\.given, onChangeText: \(t: string\) => given\.onChangeText!\(pointTyped\(t, given\.value\)\)/);
});
