// The home hero's night sky: stars that twinkle, a crescent moon that rises slowly and a warm gold glow on the horizon,
// behind the "book with an extra night" words. CSS only, decorative, transform and opacity only, fixed in the hero's own
// box (no layout shift). Stops with reduced motion and the pause control (globals.css).
const STARS = Array.from({ length: 46 }, (_, i) => ({ x: (i * 53 + 11) % 100, y: (i * 37 + 7) % 78, s: 1 + (i % 3), d: (i * 0.37) % 4 }));

export function HeroSky() {
  return (
    <div className="bk-sky" aria-hidden="true">
      <span className="bk-sky__glow" />
      {STARS.map((s, i) => <i key={i} className="bk-sky__star" style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s, animationDelay: `${s.d}s` }} />)}
      <span className="bk-sky__moon" />
    </div>
  )
}
