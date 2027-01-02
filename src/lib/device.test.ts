import test from 'node:test';
import assert from 'node:assert/strict';
import { appLabel, deviceLabel, isDeviceId } from './device.ts';

test('the notice of a new sign-in names the browser and the system, with no version', () => {
  assert.equal(deviceLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0'), 'Edge on Windows');
  assert.equal(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'), 'Safari on iPhone');
  assert.equal(deviceLabel('Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36 BoookApp/12'), 'The BOOOK app on Android');
  assert.equal(deviceLabel(null), 'A browser');
  assert.equal(appLabel('ios'), 'The BOOOK app on iPhone or iPad');
});
test('only an id we made counts as a device', () => { assert.ok(isDeviceId('a'.repeat(32))); assert.ok(!isDeviceId('A'.repeat(32))); assert.ok(!isDeviceId(5)); });
