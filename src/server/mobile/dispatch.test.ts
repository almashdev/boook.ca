import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDispatch, routeKey, type DispatchDeps } from './dispatch.ts';
import { MOBILE_ROUTES } from '../../features/mobile/contract.ts';

const TOKEN = 'a'.repeat(64);
function setup(staff: unknown) {
  const called: string[] = [];
  const handlers: DispatchDeps['handlers'] = Object.fromEntries(MOBILE_ROUTES.map((r) => [routeKey(r), async () => { called.push(routeKey(r)); return Response.json({ ok: true, data: {} }); }]));
  const handle = makeDispatch({
    handlers, me: async () => ({ id: 'p1' }), staff: async () => staff, who: async () => 'addr', rateOk: async () => true, ip: () => null, onError: () => null
  });
  const call = (r: { method: string; path: string }, auth = true) => handle(new Request(`https://x.test/api/m/v1${r.path}`, { method: r.method, headers: auth ? { authorization: `Bearer ${TOKEN}` } : {} }), r.path.replace(/:id/, 'abc').split('/').filter(Boolean));
  return { call, called };
}

test('every route with auth staff answers 401 without a valid staff session, and its handler never runs', async () => {
  const staffRoutes = MOBILE_ROUTES.filter((r) => r.auth === 'staff');
  assert.ok(staffRoutes.length > 20, 'the list of staff routes was not read');
  for (const noStaff of [null, undefined]) {
    const { call, called } = setup(noStaff);
    for (const r of staffRoutes) {
      assert.equal((await call(r)).status, 401, routeKey(r));
      assert.equal((await call(r, false)).status, 401, `${routeKey(r)} without a header`);
    }
    assert.deepEqual(called, []);
  }
});
test('a staff session lets every staff route reach its handler (the handler checks the role itself)', async () => {
  const { call, called } = setup({ id: 's1', role: 'admin' });
  const staffRoutes = MOBILE_ROUTES.filter((r) => r.auth === 'staff');
  for (const r of staffRoutes) assert.equal((await call(r)).status, 200, routeKey(r));
  assert.equal(called.length, staffRoutes.length);
});
test('a staff check that throws is a 401, not a 500', async () => {
  const called: string[] = [];
  const staffRoute = MOBILE_ROUTES.find((r) => r.auth === 'staff')!;
  const handle = makeDispatch({ handlers: { [routeKey(staffRoute)]: async () => { called.push('x'); return new Response('ok'); } }, me: async () => null, staff: async () => { throw new Error('hub down'); }, who: async () => 'a', rateOk: async () => true, ip: () => null, onError: () => null });
  const r = await handle(new Request(`https://x.test/api/m/v1${staffRoute.path}`, { method: staffRoute.method }), staffRoute.path.replace(/:id/, 'abc').split('/').filter(Boolean));
  assert.equal(r.status, 401); assert.deepEqual(called, []);
});
test('public routes need no session and guest routes need an account session', async () => {
  const { call } = setup(null);
  assert.equal((await call({ method: 'GET', path: '/meta' }, false)).status, 200);
  const guest = MOBILE_ROUTES.find((r) => r.auth === 'guest')!;
  const noMe = makeDispatch({ handlers: { [routeKey(guest)]: async () => new Response('ok') }, me: async () => null, staff: async () => null, who: async () => 'a', rateOk: async () => true, ip: () => null, onError: () => null });
  assert.equal((await noMe(new Request(`https://x.test/api/m/v1${guest.path}`, { method: guest.method, headers: { authorization: `Bearer ${TOKEN}` } }), guest.path.replace(/:id/, 'abc').split('/').filter(Boolean))).status, 401);
});
test('a route marked staff in the contract is dispatched by the same function that mobile.ts uses', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../mobile.ts', import.meta.url), 'utf8');
  assert.match(src, /makeDispatch\(/); assert.match(src, /staff: requireMobileAdmin/);
});

test('the token of an Admin who looks at an account reads, and every other route of the guest is refused', async () => {
  const called: string[] = [];
  const handlers: DispatchDeps['handlers'] = Object.fromEntries(MOBILE_ROUTES.map((r) => [routeKey(r), async () => { called.push(routeKey(r)); return Response.json({ ok: true }); }]));
  const handle = makeDispatch({ handlers, me: async () => ({ id: 'p1', view: true }), staff: async () => null, who: async () => 'a', rateOk: async () => true, ip: () => null, onError: () => null });
  const guest = MOBILE_ROUTES.filter((r) => r.auth === 'guest');
  for (const r of guest) {
    const a = await handle(new Request(`https://x.test/api/m/v1${r.path}`, { method: r.method, headers: { authorization: `Bearer ${TOKEN}` } }), r.path.replace(/:id/, 'abc').split('/').filter(Boolean));
    assert.equal(a.status, r.method === 'GET' ? 200 : 403, routeKey(r));
  }
  assert.ok(called.length > 10 && called.every((k) => k.startsWith('GET ')));
});
