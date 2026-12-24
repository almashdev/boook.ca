import Link from "next/link"
import { Star, MapPin, Key, Headphones } from "lucide-react"

const perks = [
  {
    icon: Star,
    title: "Curated Properties",
    description: "Hand-picked homes and suites, verified for quality and comfort before you ever check in.",
  },
  {
    icon: MapPin,
    title: "Prime Locations",
    description: "Properties in the best neighbourhoods, close to where you need to be.",
  },
  {
    icon: Key,
    title: "Seamless Check-In",
    description: "Keyless entry, flexible arrival times, no awkward handoffs or waiting around.",
  },
  {
    icon: Headphones,
    title: "24/7 Guest Support",
    description: "Real humans available around the clock. Something feels off? We sort it.",
  },
]

export function GuestExperience() {
  return (
    <section className="py-14 md:py-24 px-6 bg-[#F8F7F5]">
      <div className="container mx-auto">
        <div
          className="mb-10 md:mb-16"
        >
          <p className="text-sm font-medium text-[#7A5F14] tracking-widest uppercase mb-3">
            For Guests
          </p>
          <h2 className="text-3xl md:text-5xl font-bold text-[#0A0A0A] max-w-xl leading-tight">
            Stay somewhere that feels like home
          </h2>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-10">
          {perks.map((perk) => (
            <div
              key={perk.title}
            >
              <perk.icon className="w-8 h-8 text-[#C9A84C] mb-4" />
              <h3 className="text-lg font-semibold text-[#0A0A0A] mb-2">
                {perk.title}
              </h3>
              <p className="text-gray-600 text-sm leading-relaxed">
                {perk.description}
              </p>
            </div>
          ))}
        </div>

        <div
          className="mt-12"
        >
          <Link
            href="/book"
            className="inline-flex items-center gap-2 bg-[#0A0A0A] text-white px-8 py-4 font-semibold hover:bg-[#C9A84C] transition-colors duration-200"
          >
            Browse Stays
          </Link>
        </div>
      </div>
    </section>
  )
}
