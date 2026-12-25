import Link from "next/link"

const SIDES = [
  { title: "Own a small stay?", text: "Apply and we run it for you: listing, guests, cleaning and a statement every month.", href: "/owners", label: "For owners of small stays" },
  { title: "Rent out a car, a boat or a jet ski?", text: "Post your listing for free. You set the price and the calendar, and you answer each request.", href: "/post-a-listing", label: "Post a listing" },
]

export function CTABanner() {
  return (
    <section className="bg-[#0A0A0A] grid md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-white/10">
      {SIDES.map((s) => (
        <div key={s.href} className="py-12 px-6 md:py-20 md:px-12">
          <h2 className="text-3xl md:text-4xl font-bold text-white mb-3">{s.title}</h2>
          <p className="text-white/70 mb-8 max-w-md">{s.text}</p>
          <Link href={s.href} className="inline-block px-8 py-4 border border-white text-white font-medium hover:bg-white hover:text-[#0A0A0A] transition-colors">{s.label}</Link>
        </div>
      ))}
    </section>
  )
}
