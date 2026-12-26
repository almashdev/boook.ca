import { test } from 'node:test';
import assert from 'node:assert/strict';
import { callSql } from './call-sql.ts';

test('a list goes as JSON, and as a Postgres array where the function takes one', () => {
  assert.deepEqual(callSql('supply_ajar_sync', { p: [{ a: 1 }] }), { text: 'select app.supply_ajar_sync(p => $1::text::jsonb) as r', params: ['[{"a":1}]'] });
  assert.deepEqual(callSql('sign_notices_sent', { p_ids: [3, 4] }), { text: 'select app.sign_notices_sent(p_ids => $1) as r', params: ['{"3","4"}'] });
  assert.deepEqual(callSql('files_purged', { p_ids: [] }).params, ['{}']);
  assert.deepEqual(callSql('files_purged', { p_ids: ['a,b', 'c"d'] }).params, ['{"a,b","c\\"d"}']);
  assert.throws(() => callSql('x; drop', {}));
});
