import { createHash, createPublicKey, verify, X509Certificate, type KeyObject } from 'node:crypto';
import { decodeCbor, type Cbor } from './cbor.ts';

// Apple App Attest, checked the way Apple's "Validating apps that connect to your server" lists it. Pure: the caller
// brings the root certificate, the app id (TEAMID.bundle id) and the stored key.
const sha256 = (...parts: Buffer[]) => createHash('sha256').update(Buffer.concat(parts)).digest();
const NONCE_OID = Buffer.from('06092a864886f763640802', 'hex'); // 1.2.840.113635.100.8.2
const AAGUID = { production: Buffer.concat([Buffer.from('appattest'), Buffer.alloc(7)]), development: Buffer.from('appattestdevelop') };

export class AttestRefusal extends Error {}
const refuse = (why: string): never => { throw new AttestRefusal(why); };
const asMap = (v: Cbor, why: string): { [k: string]: Cbor } => (v && typeof v === 'object' && !Buffer.isBuffer(v) && !Array.isArray(v) ? (v as { [k: string]: Cbor }) : refuse(why));

/** One DER item at `at`: its tag, the start and end of its content, and where the next item begins. */
function tlv(b: Buffer, at: number): { tag: number; start: number; end: number } {
  const tag = b[at], first = b[at + 1];
  if (tag === undefined || first === undefined) return refuse('der');
  let len = first, start = at + 2;
  if (first & 0x80) { const n = first & 0x7f; if (n < 1 || n > 3) return refuse('der'); len = 0; for (let i = 0; i < n; i++) len = len * 256 + (b[at + 2 + i] ?? 0); start = at + 2 + n; }
  if (start + len > b.length) return refuse('der');
  return { tag, start, end: start + len };
}

/** The 32-byte nonce in the leaf certificate's extension: SEQUENCE { [1] { OCTET STRING } } inside the extension's OCTET STRING. */
export function certNonce(der: Buffer): Buffer {
  const at = der.indexOf(NONCE_OID);
  if (at < 0) return refuse('no nonce in certificate');
  let t = tlv(der, at + NONCE_OID.length);
  if (t.tag === 0x01) t = tlv(der, t.end); // optional "critical" flag
  if (t.tag !== 0x04) return refuse('der');
  const seq = tlv(der, t.start); if (seq.tag !== 0x30) return refuse('der');
  const ctx = tlv(der, seq.start); if (ctx.tag !== 0xa1) return refuse('der');
  const oct = tlv(der, ctx.start); if (oct.tag !== 0x04 || oct.end - oct.start !== 32) return refuse('der');
  return der.subarray(oct.start, oct.end);
}

const point = (k: KeyObject): Buffer => { const spki = k.export({ type: 'spki', format: 'der' }); return spki.subarray(spki.length - 65); };

export interface AttestIn { attestation: Buffer; keyId: string; challenge: string; appId: string; rootPem: string; development: boolean; now?: Date }
/** Checks an attestation object. Returns the key to keep (PEM). Throws AttestRefusal when any step fails. */
export function verifyAttestation(a: AttestIn): { publicKey: string } {
  const top = asMap(decodeCbor(a.attestation), 'not a document');
  const stmt = asMap(top.attStmt ?? 0, 'no statement'), authData = top.authData;
  const x5c = stmt.x5c;
  if (top.fmt !== 'apple-appattest' || !Buffer.isBuffer(authData) || !Array.isArray(x5c) || x5c.length !== 2 || !x5c.every(Buffer.isBuffer)) return refuse('format');
  const [leaf, mid, root] = [new X509Certificate(x5c[0] as Buffer), new X509Certificate(x5c[1] as Buffer), new X509Certificate(a.rootPem)];
  const now = a.now ?? new Date();
  for (const c of [leaf, mid, root]) if (now < new Date(c.validFrom) || now > new Date(c.validTo)) return refuse('certificate dates');
  if (!leaf.checkIssued(mid) || !leaf.verify(mid.publicKey) || !mid.checkIssued(root) || !mid.verify(root.publicKey)) return refuse('chain');
  // the nonce: SHA256(authData || SHA256(challenge)) must be what Apple put in the leaf certificate
  if (!certNonce(leaf.raw).equals(sha256(authData, sha256(Buffer.from(a.challenge, 'utf8'))))) return refuse('nonce');
  const keyId = Buffer.from(a.keyId, 'base64');
  if (!sha256(point(leaf.publicKey)).equals(keyId)) return refuse('key id');
  if (authData.length < 55 || !authData.subarray(0, 32).equals(sha256(Buffer.from(a.appId, 'utf8')))) return refuse('app id');
  if (authData.readUInt32BE(33) !== 0) return refuse('counter');
  if (!authData.subarray(37, 53).equals(a.development ? AAGUID.development : AAGUID.production)) return refuse('environment');
  const idLen = authData.readUInt16BE(53);
  if (!authData.subarray(55, 55 + idLen).equals(keyId)) return refuse('credential id');
  return { publicKey: leaf.publicKey.export({ type: 'spki', format: 'pem' }).toString() };
}

export interface AssertIn { assertion: Buffer; challenge: string; appId: string; publicKey: string; counter: number }
/** Checks an assertion with the stored key. Returns the new counter; the caller must store it and refuse a replay. */
export function verifyAssertion(a: AssertIn): { counter: number } {
  const m = asMap(decodeCbor(a.assertion), 'not a document');
  const sig = m.signature, authData = m.authenticatorData;
  if (!Buffer.isBuffer(sig) || !Buffer.isBuffer(authData) || authData.length < 37) return refuse('format');
  const nonce = sha256(authData, sha256(Buffer.from(a.challenge, 'utf8')));
  if (!verify('sha256', nonce, createPublicKey(a.publicKey), sig)) return refuse('signature');
  if (!authData.subarray(0, 32).equals(sha256(Buffer.from(a.appId, 'utf8')))) return refuse('app id');
  const counter = authData.readUInt32BE(33);
  if (counter <= a.counter) return refuse('replay');
  return { counter };
}
