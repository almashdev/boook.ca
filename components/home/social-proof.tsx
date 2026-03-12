"use client"

const marqueeText = "7+ Years Property Rental  ·  9+ Years Maintenance  ·  5+ Years Vehicle Rental  ·  GTA + USA Markets  ·"

export function SocialProof() {
  return (
    <section className="py-4 bg-[#0A0A0A] overflow-hidden">
      <style>{`
        @keyframes marquee {
          0% { transform: translateX(0); }
          100% { transform: translateX(-25%); }
        }
        .marquee-track {
          display: flex;
          width: max-content;
          animation: marquee 28s linear infinite;
        }
        .marquee-track:hover {
          animation-play-state: paused;
        }
      `}</style>
      <div className="marquee-track">
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className="text-sm font-medium text-white/60 uppercase tracking-widest whitespace-nowrap px-8"
          >
            {marqueeText}
          </span>
        ))}
      </div>
    </section>
  )
}
