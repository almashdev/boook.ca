import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { decodeCbor } from './cbor.ts';
import { AttestRefusal, verifyAssertion, verifyAttestation } from './apple.ts';
import { playProblem } from './play.ts';
import { attestRequired, readProof } from './rules.ts';
import { MOBILE_ROUTES } from '../../../features/mobile/contract.ts';

const sha = (...p: Buffer[]) => createHash('sha256').update(Buffer.concat(p)).digest();
const bytes = (b: Buffer) => Buffer.concat([Buffer.from([0x40 + b.length < 0x58 ? 0x40 + b.length : 0x58, ...(b.length < 24 ? [] : [b.length])]), b]);
const text = (s: string) => Buffer.concat([Buffer.from([0x60 + s.length]), Buffer.from(s)]);
const NONCE = 'a'.repeat(48), APP = 'TEAM123456.ca.boook.app';

// An assertion the way an iPhone builds it: CBOR { signature, authenticatorData }, signed over authData || SHA256(challenge).
function assertion(counter: number, nonce: string, appId: string, key = generateKeyPairSync('ec', { namedCurve: 'P-256' })) {
  const flags = Buffer.alloc(5); flags.writeUInt32BE(counter, 1);
  const authData = Buffer.concat([sha(Buffer.from(appId)), flags]);
  const sig = sign('sha256', sha(authData, sha(Buffer.from(nonce))), key.privateKey);
  const doc = Buffer.concat([Buffer.from([0xa2]), text('signature'), bytes(sig), text('authenticatorData'), bytes(authData)]);
  return { doc, pem: key.publicKey.export({ type: 'spki', format: 'pem' }).toString() };
}

test('an assertion from the real key, app and nonce is accepted and moves the counter', () => {
  const a = assertion(3, NONCE, APP);
  assert.deepEqual(verifyAssertion({ assertion: a.doc, challenge: NONCE, appId: APP, publicKey: a.pem, counter: 2 }), { counter: 3 });
});
test('a replay, another nonce, another app or another key is refused', () => {
  const a = assertion(3, NONCE, APP);
  assert.throws(() => verifyAssertion({ assertion: a.doc, challenge: NONCE, appId: APP, publicKey: a.pem, counter: 3 }), AttestRefusal);
  assert.throws(() => verifyAssertion({ assertion: a.doc, challenge: 'b'.repeat(48), appId: APP, publicKey: a.pem, counter: 0 }), AttestRefusal);
  assert.throws(() => verifyAssertion({ assertion: a.doc, challenge: NONCE, appId: 'TEAM123456.evil.app', publicKey: a.pem, counter: 0 }), AttestRefusal);
  assert.throws(() => verifyAssertion({ assertion: a.doc, challenge: NONCE, appId: APP, publicKey: assertion(1, NONCE, APP).pem, counter: 0 }), AttestRefusal);
});
test('a made-up attestation is refused', () => {
  assert.throws(() => verifyAttestation({ attestation: Buffer.from([0xa0]), keyId: 'x', challenge: NONCE, appId: APP, rootPem: '', development: false }), AttestRefusal);
  assert.throws(() => decodeCbor(Buffer.from([0xff])), RangeError);
});
test('the Play verdict must match package, nonce, freshness, app and device', () => {
  const now = Date.now(), want = { packageName: 'ca.boook.app', nonce: NONCE, now };
  const good = { requestDetails: { requestPackageName: 'ca.boook.app', requestHash: NONCE, timestampMillis: String(now - 5000) },
    appIntegrity: { appRecognitionVerdict: 'PLAY_RECOGNIZED' }, deviceIntegrity: { deviceRecognitionVerdict: ['MEETS_DEVICE_INTEGRITY'] } };
  assert.equal(playProblem(good, want), null);
  assert.equal(playProblem(null, want), 'no verdict');
  assert.equal(playProblem({ ...good, requestDetails: { ...good.requestDetails, requestHash: 'x' } }, want), 'nonce');
  assert.equal(playProblem({ ...good, requestDetails: { ...good.requestDetails, requestPackageName: 'evil' } }, want), 'package');
  assert.equal(playProblem({ ...good, requestDetails: { ...good.requestDetails, timestampMillis: String(now - 3_600_000) } }, want), 'old');
  assert.equal(playProblem({ ...good, appIntegrity: { appRecognitionVerdict: 'UNRECOGNIZED_VERSION' } }, want), 'app');
  assert.equal(playProblem({ ...good, deviceIntegrity: { deviceRecognitionVerdict: [] } }, want), 'device');
});
test('a form proof is read by shape and the setting decides when it is needed', () => {
  assert.ok(readProof({ platform: 'ios', nonce: NONCE, key_id: 'abcd+/=', assertion: 'QUJD' }));
  assert.ok(readProof({ platform: 'android', nonce: NONCE, token: 'a.b-c_d' }));
  for (const bad of [null, 'x', [], { platform: 'ios', nonce: 'short', key_id: 'a', assertion: 'b' }, { platform: 'web', nonce: NONCE }, { platform: 'android', nonce: NONCE, token: '' }]) assert.equal(readProof(bad), null);
  assert.deepEqual([attestRequired('on', false), attestRequired('off', true), attestRequired('auto', true), attestRequired('auto', false), attestRequired(null, true)], [true, false, true, false, true]);
});
test('the nonce route is public and limited, and the register route too', () => {
  for (const p of ['/attest/nonce', '/attest/register']) { const r = MOBILE_ROUTES.find((x) => x.path === p); assert.ok(r && r.auth === 'public' && r.perMinute > 0); }
});
