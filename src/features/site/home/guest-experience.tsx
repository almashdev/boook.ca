import Link from "next/link"
import { CalendarCheck, FileText, MapPin, ShieldCheck } from "lucide-react"

// Only what the site does today and anyone can check on it (owner, Dec 24: no claim without proof).
const FACTS = [
  { icon: MapPin, title: "One list", text: "Cars, boats, jet skis, stays and chauffeurs together. Pick what you want, the place and the dates." },
  { icon: CalendarCheck, title: "Our stays show their calendar", text: "Each of our own stays has a calendar with the nights that are taken, so you ask for nights that are free." },
  { icon: FileText, title: "The price in writing first", text: "For our own stays you get an offer with every line of the price, and you sign the agreement before you pay." },
  { icon: ShieldCheck, title: "Local businesses answer you", text: "Ask one for your dates for free. The business says yes or no, and you pay the business, not us." },
]

export function GuestExperience() {
  return (
    <section className="py-14 md:py-20 px-6 bg-[#F8F7F5]">
      <div className="container mx-auto">
        <h2 className="text-3xl md:text-4xl font-bold text-[#0A0A0A] max-w-xl leading-tight mb-10">How booking here works</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-10">
          {FACTS.map((f) => (
            <div key={f.title}>
              <f.icon className="w-8 h-8 text-[#C9A84C] mb-4" aria-hidden="true" />
              <h3 className="text-lg font-semibold text-[#0A0A0A] mb-2">{f.title}</h3>
              <p className="text-gray-600 text-sm leading-relaxed">{f.text}</p>
            </div>
          ))}
        </div>
        <p className="mt-10 flex flex-wrap gap-x-6 gap-y-2"><Link href="/how-it-works" className="underline font-medium">The steps from request to check-out</Link><Link href="/guides" className="underline font-medium">Read the guides first</Link></p>
      </div>
    </section>
  )
}
