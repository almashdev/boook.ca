import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import * as app from './agents-model.ts';

// The site's copy is the kit in the repository's root. The app's own CI step installs only the app, so there the check has nothing to read.
const kit = new URL('../../../../../node_modules/@almash/kit/dist/agents/model.js', import.meta.url);
test('the app says the same words about an agent as the site', { skip: !existsSync(kit.pathname) }, async () => {
  const site = await import(kit.href) as typeof app;
  assert.deepEqual(app.STATUS_WORDS, site.STATUS_WORDS); assert.deepEqual(app.SOURCE_WORDS, site.SOURCE_WORDS);
  for (const enabled of [true, false]) for (const has_key of [true, false]) for (const trained of [true, false]) {
    const r = { enabled, has_key, academy: { sections: 3, passed: 1, trained } };
    assert.equal(app.agentState(r), site.agentState(r));
  }
  const row = { role: 'operations', label: 'Operations', name: 'Gordon', enabled: true } as app.AgentRole, roles = [{ ...row, desks: [row, { ...row, role: 'crew', label: 'Crew' }] }, { ...row, role: 'sales', label: 'Sales', name: null }];
  for (const r of ['operations', 'crew', 'sales', 'nobody']) assert.equal(app.agentName(roles, r), site.agentName(roles, r));
  assert.equal(app.agentName(roles, 'crew'), 'Gordon, Crew desk');
});
