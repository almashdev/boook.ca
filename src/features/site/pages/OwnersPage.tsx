"use client"

import { useState, useEffect } from "react"
import { useKept } from "@almash/kit/forms/keep"
import { AppleRelayNote } from "@almash/kit/forms/relay-note"
import { WhatsApp, sendForm, tierLabel, useSite } from "@/features/site/SiteContext"
import Link from "next/link"

const PROPERTY_SERVICES = [
  "Listing Creation & Optimization",
  "Dynamic Pricing & Revenue Management",
  "24/7 Guest Communication",
  "Cleaning & Turnover",
  "Check-in Logistics",
  "Review Management",
  "Ongoing Maintenance",
  "Concierge Upsell Revenue Share",
]

const VEHICLE_SERVICES = [
  "Listing & Pricing Optimization",
  "Booking Management & Guest Vetting",
  "Delivery & Pickup",
  "Cleaning & Detailing",
  "Claims & Incident Support",
]

const DEFAULT_FEE_TIERS = [
  { from: 1, to: 1, pct: 35 }, { from: 2, to: 3, pct: 28 }, { from: 4, to: 6, pct: 22 }, { from: 7, to: 10, pct: 18 }, { from: 11, to: null, pct: 15 },
]

const INVESTOR_STEPS = [
  { num: "1", title: "Market Analysis", desc: "We identify high-yield markets and property types based on live demand data." },
  { num: "2", title: "Acquisition Guidance", desc: "We advise on purchase price, location, and ROI projections before you commit." },
  { num: "3", title: "Setup & Furnishing", desc: "Full turnkey setup: design, furnishing, photography, and listing creation." },
  { num: "4", title: "Listing Launch", desc: "Multi-platform launch across Airbnb, Vrbo, and direct booking channels." },
  { num: "5", title: "BOOOK Manages Everything", desc: "Ongoing management, reporting, and optimization from day one." },
]

const EXPERIENCE_TAGS = [
  "Boat Rentals",
  "Club Access",
  "Event Tickets",
  "Airport Transfers",
  "Exotic Cars",
  "Private Chefs",
]

const NAV_SECTIONS = [
  { id: "property-owners", label: "Property Owners" },
  { id: "vehicle-owners", label: "Vehicle Owners" },
  { id: "investors", label: "Investors" },
  { id: "concierge-partner", label: "Concierge Partnership" },
]

function WhatsAppLink({ label = "WhatsApp Us" }: { label?: string }) {
  return (
    <WhatsApp
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-2 px-6 py-3 bg-[#25D366] text-white font-medium hover:bg-[#25D366]/90 transition-colors"
    >
      <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white" xmlns="http://www.w3.org/2000/svg">
        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z" />
      </svg>
      {label}
    </WhatsApp>
  )
}

export default function OwnersPage() {
  // the management fee by number of listings is a setting (Admin, Settings, fee_tiers)
  const { feeTiers } = useSite()
  const FEE_TIERS = (feeTiers.length ? feeTiers : DEFAULT_FEE_TIERS).map((t) => ({ portfolio: `${tierLabel(t)} ${t.from === 1 && t.to === 1 ? "property" : "properties"}`, fee: `${t.pct}%` }))
  const [stickyNavVisible, setStickyNavVisible] = useState(false)
  const [formData, setFormData, forget] = useKept("concierge-partner", { name: "", email: "", business: "", message: "" })
  const [problem, setProblem] = useState("")
  const [formStatus, setFormStatus] = useState<"idle" | "loading" | "success" | "error">("idle")

  useEffect(() => {
    const handleScroll = () => {
      setStickyNavVisible(window.scrollY > 300)
    }
    window.addEventListener("scroll", handleScroll)
    return () => window.removeEventListener("scroll", handleScroll)
  }, [])

  const scrollTo = (id: string) => {
    const el = document.getElementById(id)
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  const handleConciergeSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormStatus("loading")
    const r = await sendForm({ form: "concierge_partner", name: formData.name, email: formData.email, message: formData.message, detail: { business: formData.business } })
    if (r.ok) { forget(); setFormStatus("success") }
    else { setProblem(r.error); setFormStatus("error") }
  }

  return (
    <div className="min-h-dvh bg-white pt-16">
      {/* Sticky sub-nav */}
      <div
        className={`sticky top-16 z-40 bg-white border-b border-gray-100 shadow-sm transition-all duration-300 ${
          stickyNavVisible ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-full pointer-events-none"
        }`}
      >
        <div className="container mx-auto px-6">
          <div className="flex gap-0 overflow-x-auto">
            {NAV_SECTIONS.map((s) => (
              <button
                key={s.id}
                onClick={() => scrollTo(s.id)}
                className="px-5 py-4 text-sm font-medium whitespace-nowrap text-gray-600 hover:text-[#0A0A0A] border-b-2 border-transparent hover:border-[#C9A84C] transition-colors"
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* SECTION: Property Owners */}
      <section id="property-owners" className="py-24 px-6 bg-white">
        <div className="container mx-auto max-w-5xl">
          <h1 className="text-4xl md:text-5xl font-bold text-[#0A0A0A] mb-6 leading-tight">
            Your property. Our operation. Your income.
          </h1>

          <div className="grid md:grid-cols-2 gap-4 mb-16">
            {PROPERTY_SERVICES.map((s) => (
              <div key={s} className="flex items-center gap-3 p-4 border border-gray-100">
                <div className="w-2 h-2 rounded-full bg-[#C9A84C] flex-shrink-0" />
                <span className="text-[#0A0A0A]">{s}</span>
              </div>
            ))}
          </div>

          {/* Fee Table */}
          <h2 className="text-xl font-semibold text-[#0A0A0A] mb-4">Management Fee Tiers</h2>
          <div className="border border-gray-200 mb-10 overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="bg-[#0A0A0A] text-white">
                  <th className="text-left p-4 text-sm font-medium">Portfolio Size</th>
                  <th className="text-right p-4 text-sm font-medium">Management Fee</th>
                </tr>
              </thead>
              <tbody>
                {FEE_TIERS.map((row, i) => (
                  <tr key={row.portfolio} className={i % 2 === 0 ? "bg-white" : "bg-gray-50"}>
                    <td className="p-4 text-sm text-[#0A0A0A]">{row.portfolio}</td>
                    <td className="p-4 text-sm text-right font-semibold text-[#C9A84C]">{row.fee}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap gap-4">
            <Link href="/#calculator" className="px-6 py-3 bg-[#0A0A0A] text-white font-medium hover:bg-[#0A0A0A]/90 transition-colors">
              Estimate My Income
            </Link>
            <Link href="/list-your-property#apply" className="px-6 py-3 bg-[#C9A84C] text-[#0A0A0A] font-bold hover:bg-[#C9A84C]/90 transition-colors">
              Apply to List Your Property
            </Link>
            <WhatsAppLink />
          </div>
        </div>
      </section>

      {/* SECTION: Vehicle Owners */}
      <section id="vehicle-owners" className="py-24 px-6 bg-gray-50">
        <div className="container mx-auto max-w-5xl">
          <h2 className="text-4xl md:text-5xl font-bold text-[#0A0A0A] mb-6 leading-tight">
            Your car earns while it sits.
          </h2>

          <div className="grid md:grid-cols-2 gap-4 mb-8">
            {VEHICLE_SERVICES.map((s) => (
              <div key={s} className="flex items-center gap-3 p-4 border border-gray-200 bg-white">
                <div className="w-2 h-2 rounded-full bg-[#C9A84C] flex-shrink-0" />
                <span className="text-[#0A0A0A]">{s}</span>
              </div>
            ))}
          </div>

          <p className="text-gray-600 mb-10 border-l-2 border-[#C9A84C] pl-4">
            Operate under your own account or through BOOOK&apos;s managed fleet, your choice.
          </p>

          <div className="flex flex-wrap gap-4">
            <Link href="/#calculator" className="px-6 py-3 bg-[#0A0A0A] text-white font-medium hover:bg-[#0A0A0A]/90 transition-colors">
              Estimate My Vehicle Income
            </Link>
            <WhatsAppLink />
          </div>
        </div>
      </section>

      {/* SECTION: Investors */}
      <section id="investors" className="py-24 px-6 bg-white">
        <div className="container mx-auto max-w-5xl">
          <h2 className="text-4xl md:text-5xl font-bold text-[#0A0A0A] mb-6 leading-tight">
            Short-term rentals as a passive investment.
          </h2>

          <div className="flex flex-col gap-0 mb-12">
            {INVESTOR_STEPS.map((step) => (
              <div key={step.num} className="flex gap-8 py-8 border-b border-gray-100 last:border-0">
                <span className="text-5xl font-bold text-[#C9A84C]/30 flex-shrink-0 w-12 leading-none">
                  {step.num}
                </span>
                <div>
                  <h3 className="text-xl font-semibold text-[#0A0A0A] mb-2">{step.title}</h3>
                  <p className="text-gray-600">{step.desc}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="bg-[#0A0A0A] p-8 mb-10">
            <p className="text-white font-semibold text-lg">
              Already own a property? We can onboard within 2 weeks.
            </p>
          </div>

          <Link href="/contact" className="inline-block px-6 py-3 bg-[#0A0A0A] text-white font-medium hover:bg-[#0A0A0A]/90 transition-colors">
            Book a Strategy Call
          </Link>
        </div>
      </section>

      {/* SECTION: Concierge Partner */}
      <section id="concierge-partner" className="py-24 px-6 bg-gray-50">
        <div className="container mx-auto max-w-5xl">
          <h2 className="text-4xl md:text-5xl font-bold text-[#0A0A0A] mb-6 leading-tight">
            Add premium experiences to your guests.
          </h2>

          <p className="text-gray-600 max-w-2xl mb-8 leading-relaxed">
            BOOOK&apos;s concierge network is available to partner hosts and operators. We handle
            fulfillment, in-house or through our vetted partner network. You earn a revenue share
            on every booking your guests make.
          </p>

          <div className="flex flex-wrap gap-3 mb-12">
            {EXPERIENCE_TAGS.map((tag) => (
              <span
                key={tag}
                className="px-4 py-2 border border-[#C9A84C] text-[#C9A84C] text-sm font-medium"
              >
                {tag}
              </span>
            ))}
          </div>

          {formStatus === "success" ? (
            <div className="p-8 bg-white border border-gray-200 text-center">
              <p className="text-xl font-semibold text-[#0A0A0A] mb-2">Thanks! We&apos;ll be in touch soon.</p>
            </div>
          ) : (
            <form onSubmit={handleConciergeSubmit} className="bg-white p-8 border border-gray-200 max-w-lg flex flex-col gap-4">
              <h3 className="font-semibold text-[#0A0A0A] text-lg mb-2">Partner With Us</h3>
              <div>
                <label className="block text-sm font-medium text-[#0A0A0A] mb-1">Name</label>
                <input
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full border border-gray-200 p-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#0A0A0A] mb-1">Email</label>
                <input
                  id="ow-email"
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full border border-gray-200 p-3 text-sm"
                />
                <AppleRelayNote inputId="ow-email" className="text-xs text-gray-600" />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#0A0A0A] mb-1">Property or Business Name</label>
                <input
                  value={formData.business}
                  onChange={(e) => setFormData({ ...formData, business: e.target.value })}
                  className="w-full border border-gray-200 p-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#0A0A0A] mb-1">Message</label>
                <textarea
                  rows={3}
                  value={formData.message}
                  onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                  className="w-full border border-gray-200 p-3 text-sm resize-none"
                />
              </div>
              {formStatus === "error" && (
                <p className="text-red-500 text-sm">{problem}</p>
              )}
              <button
                type="submit"
                disabled={formStatus === "loading"} title={formStatus === "loading" ? 'One moment: this is still working.' : undefined}
                className="py-3 bg-[#0A0A0A] text-white font-medium disabled:opacity-50"
              >
                {formStatus === "loading" ? "Submitting..." : "Submit"}
              </button>
            </form>
          )}
        </div>
      </section>

      {/* Sticky side button: desktop only */}
      <div className="hidden lg:block fixed right-0 top-1/2 -translate-y-1/2 z-40">
        <Link
          href="/contact"
          className="block bg-[#C9A84C] text-white text-sm font-semibold px-4 py-3 writing-mode-vertical"
          style={{ writingMode: "vertical-rl", textOrientation: "mixed", letterSpacing: "0.05em" }}
        >
          Get a Custom Quote
        </Link>
      </div>
    </div>
  )
}
