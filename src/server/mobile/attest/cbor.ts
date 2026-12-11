// A small CBOR reader for what Apple sends (RFC 8949): unsigned and negative integers, byte and text strings, arrays,
// maps with text keys. Nothing else is accepted, so a strange document is refused rather than guessed at.
export type Cbor = number | bigint | Buffer | string | Cbor[] | { [k: string]: Cbor };

export function decodeCbor(buf: Buffer): Cbor {
  let at = 0;
  const need = (n: number) => { if (n < 0 || at + n > buf.length) throw new RangeError('cbor: short'); };
  const arg = (info: number): number | bigint => {
    if (info < 24) return info;
    const size = info === 24 ? 1 : info === 25 ? 2 : info === 26 ? 4 : info === 27 ? 8 : -1;
    if (size < 0) throw new RangeError('cbor: unsupported length');
    need(size);
    const v = size === 1 ? buf.readUInt8(at) : size === 2 ? buf.readUInt16BE(at) : size === 4 ? buf.readUInt32BE(at) : buf.readBigUInt64BE(at);
    at += size;
    return v;
  };
  const item = (depth: number): Cbor => {
    if (depth > 8) throw new RangeError('cbor: too deep');
    need(1);
    const b = buf[at++]!, major = b >> 5, n = arg(b & 31);
    if (major === 0) return n;
    if (major === 1) return typeof n === 'bigint' ? -1n - n : -1 - n;
    const len = Number(n);
    if (major === 2 || major === 3) { need(len); const s = buf.subarray(at, at + len); at += len; return major === 2 ? Buffer.from(s) : s.toString('utf8'); }
    if (major === 4) { if (len > 64) throw new RangeError('cbor: long array'); const a: Cbor[] = []; for (let i = 0; i < len; i++) a.push(item(depth + 1)); return a; }
    if (major === 5) {
      if (len > 64) throw new RangeError('cbor: long map');
      const m: { [k: string]: Cbor } = Object.create(null);
      for (let i = 0; i < len; i++) { const k = item(depth + 1); if (typeof k !== 'string') throw new RangeError('cbor: key'); m[k] = item(depth + 1); }
      return m;
    }
    throw new RangeError('cbor: unsupported type');
  };
  const v = item(0);
  if (at !== buf.length) throw new RangeError('cbor: trailing bytes');
  return v;
}
