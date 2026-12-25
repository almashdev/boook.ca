import { niceTop } from '@/lib/performance';

// A small column chart in plain SVG: this year's months in one colour, the same month a year before as a grey line across
// each column. The same numbers are in the table under it. A label shows on hover and to a screen reader.
export interface Bar { key: string; label: string; value: number | null; before?: number | null; say: string }
const W = 720, H = 240, L = 56, B = 28, T = 12, INK = '#9A7B22', OLD = '#52514e';
export function Bars({ title, bars, fmt, top }: { title: string; bars: Bar[]; fmt: (v: number) => string; top?: number }) {
  const max = top ?? niceTop(Math.max(...bars.flatMap((b) => [b.value ?? 0, b.before ?? 0]))), y = (v: number) => T + (H - T - B) * (1 - v / max), slot = (W - L) / bars.length, w = Math.min(36, slot * 0.6);
  return (
    <figure><svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} className="w-full h-auto min-w-[34rem]">
      {[0, 0.5, 1].map((q) => <g key={q}><line x1={L} x2={W} y1={y(max * q)} y2={y(max * q)} stroke={q ? '#e5e5e5' : '#8a8a8a'} strokeWidth="1" /><text x={L - 8} y={y(max * q) + 4} textAnchor="end" fontSize="12" fill="#52514e">{fmt(max * q)}</text></g>)}
      {bars.map((b, i) => { const x = L + slot * i + (slot - w) / 2, v = b.value ?? 0, h = y(0) - y(v), r = Math.min(4, h, w / 2); return (
        <g key={b.key} className="group"><title>{b.say}</title><rect x={L + slot * i} y={T} width={slot} height={H - T - B} fill="transparent" className="group-hover:fill-black/5" />
          {h > 0 && <path d={`M${x} ${y(0)}v${-(h - r)}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - r}z`} fill={INK} />}
          {b.before ? <line x1={x - 5} x2={x + w + 5} y1={y(b.before)} y2={y(b.before)} stroke={OLD} strokeWidth="2.5" /> : null}
          <text x={L + slot * (i + 0.5)} y={H - 8} textAnchor="middle" fontSize="12" fill="#52514e">{b.label}</text></g>); })}
    </svg></figure>);
}
export const BarKey = ({ now, before }: { now: string; before?: string }) => (
  <ul className="flex flex-wrap gap-4 text-sm mb-2"><li className="flex items-center gap-2"><span aria-hidden="true" className="inline-block w-3 h-3" style={{ background: INK }} />{now}</li>{before && <li className="flex items-center gap-2"><span aria-hidden="true" className="inline-block w-4 h-[3px]" style={{ background: OLD }} />{before}</li>}</ul>);
