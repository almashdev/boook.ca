import { deflateSync } from 'node:zlib';

// The app draws a signature as strokes (points from 0 to 1 across a 600 by 180 box). The server turns them into the same
// transparent PNG the site's signature box makes, so the database check (app.drawn_ok) and the signed copy are the same.
export type Stroke = Array<[number, number]>;
export const W = 600, H = 180;
const MAX_STROKES = 40, MAX_POINTS = 600;

/** Strokes from JSON: at most 40 strokes of 600 points; every point is clamped into the box; anything else is dropped. */
export function readStrokes(v: unknown): Stroke[] {
  if (!Array.isArray(v)) return [];
  const out: Stroke[] = [];
  for (const s of v.slice(0, MAX_STROKES)) {
    if (!Array.isArray(s)) continue;
    const pts: Stroke = [];
    for (const p of s.slice(0, MAX_POINTS)) {
      if (!Array.isArray(p) || typeof p[0] !== 'number' || typeof p[1] !== 'number' || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
      pts.push([Math.min(1, Math.max(0, p[0])), Math.min(1, Math.max(0, p[1]))]);
    }
    if (pts.length) out.push(pts);
  }
  return out;
}

/** A real signature has some length and width: a tap or a dot is refused. */
export function enough(strokes: Stroke[]): boolean {
  let len = 0, minX = 1, maxX = 0;
  for (const s of strokes) for (let i = 0; i < s.length; i++) {
    const [x, y] = s[i]!; minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    if (i > 0) { const [px, py] = s[i - 1]!; len += Math.hypot((x - px) * W, (y - py) * H); }
  }
  return len >= 60 && (maxX - minX) * W >= 25;
}

const table = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc = (b: Buffer): number => { let c = 0xffffffff; for (const x of b) c = table[(c ^ x) & 0xff]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type: string, data: Buffer): Buffer => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
};

/** The strokes as a data:image/png;base64 URL (ink #0A0A0A on transparent, lines 3 px wide), or null when they are not a signature. */
export function strokesToPng(strokes: Stroke[]): string | null {
  if (!enough(strokes)) return null;
  const alpha = new Uint8Array(W * H);
  const dot = (cx: number, cy: number) => {
    for (let y = Math.max(0, Math.floor(cy - 2)); y <= Math.min(H - 1, Math.ceil(cy + 2)); y++)
      for (let x = Math.max(0, Math.floor(cx - 2)); x <= Math.min(W - 1, Math.ceil(cx + 2)); x++)
        if ((x - cx) ** 2 + (y - cy) ** 2 <= 2.25) alpha[y * W + x] = 255;
  };
  for (const s of strokes) {
    let prev: [number, number] | null = null;
    for (const [px, py] of s) {
      const x = px * (W - 1), y = py * (H - 1);
      if (prev) { const n = Math.max(1, Math.ceil(Math.hypot(x - prev[0], y - prev[1]) * 2)); for (let i = 1; i <= n; i++) dot(prev[0] + ((x - prev[0]) * i) / n, prev[1] + ((y - prev[1]) * i) / n); } else dot(x, y);
      prev = [x, y];
    }
  }
  const raw = Buffer.alloc((W * 4 + 1) * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = y * (W * 4 + 1) + 1 + x * 4; raw[o] = 10; raw[o + 1] = 10; raw[o + 2] = 10; raw[o + 3] = alpha[y * W + x]!; }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 6;
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
  return `data:image/png;base64,${png.toString('base64')}`;
}
