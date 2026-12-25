"use client"

import { useState } from "react"
import { useKept } from "@almash/kit/forms/keep"
import { CaptureForm, captureSent } from "@almash/kit/leads/capture"
import { AppleRelayNote } from "@almash/kit/forms/relay-note"
import { LineButtons, sendForm, useSite } from "@/features/site/SiteContext"

const ROLES: Record<string, string> = { "Property Owner": "property_owner", "Vehicle Owner": "vehicle_owner", Investor: "investor", Guest: "guest", Traveler: "guest" }

/** `prefill` comes from the address (/contact?role=&city=&message=), so the calculator can bring its numbers along. */
export default function ContactPage({ prefill = {} }: { prefill?: { role?: string; city?: string; message?: string } }) {
  const { contactEmail, replyPromise } = useSite()
  const [problem, setProblem] = useState("")
  const [formData, setFormData, forget] = useKept("contact", {
    fullName: "",
    email: "",
    phone: "",
    userType: prefill.role && prefill.role in ROLES ? prefill.role : "",
    city: prefill.city?.slice(0, 80) ?? "",
    message: prefill.message?.slice(0, 500) ?? "",
  })
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle")

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setStatus("loading")
    const r = await sendForm({ form: "contact", name: formData.fullName, email: formData.email, phone: formData.phone, role: ROLES[formData.userType] ?? "",
      market: formData.city, message: formData.message, consent_marketing: false })
    if (r.ok) { captureSent("contact"); forget(); setStatus("success") }
    else { setProblem(r.error); setStatus("error") }
  }

  return (
    <div className="min-h-dvh bg-white pt-16">
      {/* Contact section */}
      <section className="py-14 md:py-24 px-6 bg-white">
        <div className="container mx-auto max-w-5xl">
          <div className="grid lg:grid-cols-2 gap-16">
            {/* Left */}
            <div>
              <h1 className="text-4xl md:text-5xl font-bold text-[#0A0A0A] mb-6">Contact BOOOK</h1>
              <p className="text-gray-700 mb-8">Ask about a stay, a car, a boat, a jet ski, a chauffeur, or a place you own. A person reads every message.</p>

              <div className="flex flex-col gap-6">
                <div>
                  <a
                    href={`mailto:${contactEmail}`}
                    className="text-lg font-medium text-[#0A0A0A] hover:underline transition-colors"
                  >
                    {contactEmail}
                  </a>
                </div>

                <LineButtons />

                {replyPromise && <p className="text-gray-600 text-sm">{replyPromise}.</p>}
              </div>
            </div>

            {/* Right: Form */}
            <div>
              {status === "success" ? (
                <div className="p-8 bg-gray-50 text-center">
                  <p className="text-xl font-semibold text-[#0A0A0A] mb-2">Message sent!</p>
                  <p className="text-gray-600">{replyPromise ? `${replyPromise}.` : "We reply by email."}</p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} method="post" className="flex flex-col gap-5">
                  <CaptureForm form="contact" />
                  <div>
                    <label htmlFor="ct-name" className="block text-sm font-medium text-[#0A0A0A] mb-1">Full Name</label>
                    <input
                      id="ct-name"
                      name="name"
                      autoComplete="name"
                      required
                      value={formData.fullName}
                      onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                      className="w-full border border-gray-300 p-3 text-sm"
                      placeholder="Jane Smith"
                    />
                  </div>
                  <div>
                    <label htmlFor="ct-email" className="block text-sm font-medium text-[#0A0A0A] mb-1">Email</label>
                    <input
                      autoComplete="email"
                      id="ct-email"
                      name="email"
                      type="email"
                      required
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className="w-full border border-gray-300 p-3 text-sm"
                      placeholder="jane@example.com"
                    />
                    <AppleRelayNote inputId="ct-email" className="text-xs text-gray-600" />
                  </div>
                  <div>
                    <label htmlFor="ct-phone" className="block text-sm font-medium text-[#0A0A0A] mb-1">Phone</label>
                    <input
                      id="ct-phone"
                      name="phone"
                      autoComplete="tel"
                      type="tel"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      className="w-full border border-gray-300 p-3 text-sm"
                      placeholder="+1 (416) 555-0100"
                    />
                  </div>
                  <div>
                    <label htmlFor="ct-role" className="block text-sm font-medium text-[#0A0A0A] mb-1">I am a</label>
                    <select
                      id="ct-role"
                      value={formData.userType}
                      onChange={(e) => setFormData({ ...formData, userType: e.target.value })}
                      className="w-full border border-gray-300 p-3 text-sm bg-white"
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
                    <label htmlFor="ct-city" className="block text-sm font-medium text-[#0A0A0A] mb-1">City or town</label>
                    <input
                      id="ct-city"
                      value={formData.city}
                      onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                      className="w-full border border-gray-300 p-3 text-sm"
                      placeholder="For example Toronto or Barrie"
                    />
                  </div>
                  <div>
                    <label htmlFor="ct-message" className="block text-sm font-medium text-[#0A0A0A] mb-1">Message</label>
                    <textarea
                      id="ct-message"
                      rows={4}
                      value={formData.message}
                      onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                      className="w-full border border-gray-300 p-3 text-sm resize-none"
                      placeholder="How can we help you?"
                    />
                  </div>
                  {status === "error" && (
                    <p role="alert" className="text-red-700 text-sm">{problem}</p>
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
