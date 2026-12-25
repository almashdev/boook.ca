"use client"

import { useState } from "react"
import { useKept } from "@almash/kit/forms/keep"
import { AppleRelayNote } from "@almash/kit/forms/relay-note"
import { LineButtons, WhatsApp, sendForm, useSite } from "@/features/site/SiteContext"

const VALUES = [
  { label: "Transparent", desc: "No hidden fees, no surprises." },
  { label: "Systems-Driven", desc: "Repeatable processes at every step." },
  { label: "Owner-First", desc: "Your income is our priority." },
  { label: "Guest-Obsessed", desc: "5-star experiences every time." },
]

const ROLES: Record<string, string> = { "Property Owner": "property_owner", "Vehicle Owner": "vehicle_owner", Investor: "investor", Guest: "guest", Traveler: "guest" }

export default function ContactPage() {
  const { contactEmail } = useSite()
  const [problem, setProblem] = useState("")
  const [formData, setFormData, forget] = useKept("contact", {
    fullName: "",
    email: "",
    phone: "",
    userType: "",
    city: "",
    message: "",
  })
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle")

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setStatus("loading")
    const r = await sendForm({ form: "contact", name: formData.fullName, email: formData.email, phone: formData.phone, role: ROLES[formData.userType] ?? "",
      market: formData.city, message: formData.message, consent_marketing: false })
    if (r.ok) { forget(); setStatus("success") }
    else { setProblem(r.error); setStatus("error") }
  }

  return (
    <div className="min-h-dvh bg-white pt-16">
      {/* About section */}
      <section className="py-24 px-6 bg-[#0A0A0A]">
        <div className="container mx-auto max-w-5xl">
          <h1 className="text-4xl md:text-5xl font-bold text-white mb-10 leading-tight">
            Built by operators, for operators.
          </h1>

          {/* Stat row */}
          <div className="flex flex-wrap gap-12 mb-10">
            {[
              { value: "7+ Years", label: "Property Rental" },
              { value: "9+ Years", label: "Property Maintenance" },
              { value: "5+ Years", label: "Vehicle Rental" },
            ].map((s) => (
              <div key={s.label}>
                <p className="text-3xl font-bold text-[#C9A84C]">{s.value}</p>
                <p className="text-white/60 text-sm mt-1">{s.label}</p>
              </div>
            ))}
          </div>

          <p className="text-white/70 max-w-2xl leading-relaxed mb-12">
            BOOOK was built in Toronto by people who have managed properties and vehicles firsthand
            across the GTA and US markets. No outsourced ops, no middlemen.
          </p>

          {/* 4-value grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {VALUES.map((v) => (
              <div key={v.label} className="border border-white/10 p-6">
                <p className="font-semibold text-white mb-2">{v.label}</p>
                <p className="text-white/50 text-sm">{v.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Contact section */}
      <section className="py-24 px-6 bg-white">
        <div className="container mx-auto max-w-5xl">
          <div className="grid lg:grid-cols-2 gap-16">
            {/* Left */}
            <div>
              <h2 className="text-4xl font-bold text-[#0A0A0A] mb-8">{"Let's talk."}</h2>

              <div className="flex flex-col gap-6">
                <div>
                  <a
                    href={`mailto:${contactEmail}`}
                    className="text-lg font-medium text-[#0A0A0A] hover:text-[#C9A84C] transition-colors"
                  >
                    {contactEmail}
                  </a>
                </div>

                <LineButtons />

                <div>
                  <WhatsApp
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-6 py-3 bg-[#25D366] text-white font-medium hover:bg-[#25D366]/90 transition-colors"
                  >
                    <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white" xmlns="http://www.w3.org/2000/svg">
                      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z" />
                    </svg>
                    Message us on WhatsApp
                  </WhatsApp>
                </div>

                <p className="text-gray-500 text-sm">
                  We respond within 2 hours during business hours.
                </p>
              </div>
            </div>

            {/* Right: Form */}
            <div>
              {status === "success" ? (
                <div className="p-8 bg-gray-50 text-center">
                  <p className="text-xl font-semibold text-[#0A0A0A] mb-2">Message sent!</p>
                  <p className="text-gray-500">{"We'll be in touch within 2 hours."}</p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="flex flex-col gap-5">
                  <div>
                    <label className="block text-sm font-medium text-[#0A0A0A] mb-1">Full Name</label>
                    <input
                      required
                      value={formData.fullName}
                      onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                      className="w-full border border-gray-200 p-3 text-sm"
                      placeholder="Jane Smith"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#0A0A0A] mb-1">Email</label>
                    <input
                      id="ct-email"
                      type="email"
                      required
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className="w-full border border-gray-200 p-3 text-sm"
                      placeholder="jane@example.com"
                    />
                    <AppleRelayNote inputId="ct-email" className="text-xs text-gray-600" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#0A0A0A] mb-1">Phone</label>
                    <input
                      type="tel"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      className="w-full border border-gray-200 p-3 text-sm"
                      placeholder="+1 (416) 555-0100"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#0A0A0A] mb-1">I am a</label>
                    <select
                      value={formData.userType}
                      onChange={(e) => setFormData({ ...formData, userType: e.target.value })}
                      className="w-full border border-gray-200 p-3 text-sm bg-white"
                    >
                      <option value="">Select one...</option>
                      <option>Property Owner</option>
                      <option>Vehicle Owner</option>
                      <option>Investor</option>
                      <option>Guest</option>
                      <option>Traveler</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#0A0A0A] mb-1">City / Market</label>
                    <input
                      value={formData.city}
                      onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                      className="w-full border border-gray-200 p-3 text-sm"
                      placeholder="e.g., Toronto, GTA, Miami"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#0A0A0A] mb-1">Message</label>
                    <textarea
                      rows={4}
                      value={formData.message}
                      onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                      className="w-full border border-gray-200 p-3 text-sm resize-none"
                      placeholder="How can we help you?"
                    />
                  </div>
                  {status === "error" && (
                    <p className="text-red-500 text-sm">{problem}</p>
                  )}
                  <button
                    type="submit"
                    disabled={status === "loading"} title={status === "loading" ? 'One moment: this is still working.' : undefined}
                    className="py-3 bg-[#0A0A0A] text-white font-medium hover:bg-[#0A0A0A]/90 transition-colors disabled:opacity-50"
                  >
                    {status === "loading" ? "Sending..." : "Send Message"}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
