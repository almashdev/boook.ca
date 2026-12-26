import assert from 'node:assert/strict';
import test from 'node:test';
import { hubGateway, type TextJob } from './index.ts';

const job: TextJob = { id: 't1', to: '+15555550100', body: 'Your room is ready', kind: 'transactional', signer: 'Sam', from_number_id: 'shared', written_at: '2026-12-26T15:00:00Z' };
const answers = (status: number) => hubGateway(async () => { throw new Error(`hub answered ${status}`); }).send(job);

test('what the hub answers decides what happens to a text', async () => {
  let sent: unknown;
  assert.deepEqual(await hubGateway(async (_p, b) => { sent = b; return { id: 'm1' }; }).send(job), { state: 'sent', hubId: 'm1' });
  assert.equal((sent as { written_at: string }).written_at, job.written_at);
  assert.equal((await answers(409)).state, 'held');
  assert.equal((await answers(400)).state, 'failed');
  assert.equal((await answers(429)).state, 'retry');
  assert.equal((await answers(502)).state, 'retry');
});
