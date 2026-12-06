const proof = ["7+ Years Property Rental", "9+ Years Maintenance", "5+ Years Vehicle Rental", "GTA + USA Markets"]

// The proof line wraps on a phone and never scrolls: no text runs off the screen (REQ-081).
export function SocialProof() {
  return (
    <section className="py-4 bg-[#0A0A0A]">
      <ul className="container mx-auto px-6 flex flex-wrap justify-center gap-x-8 gap-y-2 text-sm font-medium text-white/60 uppercase tracking-widest">
        {proof.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </section>
  )
}
