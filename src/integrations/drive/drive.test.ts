import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeDrive, googleDrive, pick } from './index.ts';

const f = (id: string, name: string, mimeType = 'image/jpeg', size = 100) => ({ id, name, mimeType, size });
test('only JPG and PNG under the cap, in name order, at most max', () => {
  const out = pick([f('aaaaaaaaaa10', 'photo 10.jpg'), f('aaaaaaaaaa02', 'photo 2.jpg'), f('bbbbbbbbbbbb', 'clip.mov', 'video/quicktime'), f('cccccccccccc', 'huge.jpg', 'image/jpeg', 13_000_000), f('dddddddddddd', 'plan.png', 'image/png')], 2);
  assert.deepEqual(out.map((x) => x.name), ['photo 2.jpg', 'photo 10.jpg']);
});
test('the fake lists and downloads', async () => {
  const d = fakeDrive({ folder12345: [{ ...f('file000001', 'a.jpg'), body: new Uint8Array([1]) }] });
  assert.equal((await d.list('folder12345', 5)).length, 1);
  assert.deepEqual(await d.get('file000001'), new Uint8Array([1]));
  await assert.rejects(d.list('nofolder123', 5), /not shared/);
});
test('the real adapter says when a folder is not shared', async () => {
  const get = (async () => new Response('', { status: 404 })) as unknown as typeof fetch;
  await assert.rejects(googleDrive('k', get).list('folder12345', 5), /not shared/);
  await assert.rejects(googleDrive('k', get).list("x' or 1=1", 5), /not a Drive folder/);
});
