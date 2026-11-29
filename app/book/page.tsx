"use client"

import { Honeypot } from "@/components/honeypot"
import { HONEYPOT_FIELD, honeypotValue } from "@/lib/honeypot"
import { useState, useMemo } from "react"
import Image from "next/image"
import listingsData from "@/data/listings.json"

type Listing = {
  id: string
  category: string
  title: string
  location: string
  city: string
  description: string
  price: number
  priceUnit: string
  maxGuests: number
  images: string[]
  available: boolean
  featured: boolean
}

const listings: Listing[] = listingsData as Listing[]

const CATEGORIES = [
  { value: "all", label: "All" },
  { value: "property", label: "Properties" },
  { value: "vehicle", label: "Vehicles" },
  { value: "boat", label: "Boats" },
  { value: "club", label: "Clubs & Lounges" },
  { value: "event", label: "Events & Tickets" },
]

const CITIES = [
  { value: "all", label: "All Cities" },
  { value: "Toronto", label: "Toronto" },
  { value: "GTA", label: "GTA" },
  { value: "USA", label: "USA" },
]

function AvailabilityPill({ available }: { available: boolean }) {
  return (
    <span
      className={`inline-block text-xs font-medium px-2.5 py-1 rounded-full ${
        available ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"
      }`}
    >
      {available ? "Available" : "Inquire"}
    </span>
  )
}

function CategoryBadge({ category }: { category: string }) {
  const labels: Record<string, string> = {
    property: "Property", vehicle: "Vehicle", boat: "Boat", club: "Club & Lounge", event: "Event",
  }
  return (
    <span className="absolute top-3 left-3 bg-[#0A0A0A]/80 text-white text-xs font-medium px-2 py-1 backdrop-blur-sm">
      {labels[category] ?? category}
    </span>
  )
}

function LocationPin() {
  return (
    <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 flex-shrink-0" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" />
      <circle cx="12" cy="9" r="2.5" />
    </svg>
  )
}

type InquiryForm = { name: string; email: string; phone: string; message: string }

function InquiryModal({
  listing, dateFrom, dateTo, guests, onClose,
}: {
  listing: Listing; dateFrom: string; dateTo: string; guests: number; onClose: () => void
}) {
  const [form, setForm] = useState<InquiryForm>({ name: "", email: "", phone: "", message: "" })
  const [localDateFrom, setLocalDateFrom] = useState(dateFrom)
  const [localDateTo, setLocalDateTo] = useState(dateTo)
  const [localGuests, setLocalGuests] = useState(guests)
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle")

  const nights = localDateFrom && localDateTo
    ? Math.max(1, Math.round((new Date(localDateTo).getTime() - new Date(localDateFrom).getTime()) / 86400000))
    : 1
  const estimatedTotal = listing.price * nights * Math.max(1, localGuests)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const form = e.currentTarget as HTMLFormElement
    setStatus("loading")
    try {
      const res = await fetch("/api/inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          [HONEYPOT_FIELD]: honeypotValue(form),
          listingId: listing.id, listingTitle: listing.title,
          dateFrom: localDateFrom, dateTo: localDateTo, guests: localGuests,
          ...form,
        }),
      })
      setStatus(res.ok ? "success" : "error")
    } catch {
      setStatus("error")
    }
  }

  return (
    <div
      className="fixed inset-0 z-[200] flex items-end md:items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0,0,0,0.6)" }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      <div
        className="bg-white w-full max-w-lg max-h-[90vh] overflow-y-auto"
        style={{ animation: "slideUp 0.3s ease-out" }}
      >
        <style>{`@keyframes slideUp{from{transform:translateY(40px);opacity:0}to{transform:translateY(0);opacity:1}}`}</style>

        {/* Header */}
        <div className="p-6 border-b border-gray-100 flex items-start gap-4">
          <div className="relative w-20 h-14 flex-shrink-0 overflow-hidden">
            <Image src={listing.images[0]} alt={listing.title} fill className="object-cover" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-[#0A0A0A] truncate">{listing.title}</h3>
            <p className="text-sm text-gray-500">{listing.location}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700 text-2xl leading-none flex-shrink-0">&times;</button>
        </div>

        {status === "success" ? (
          <div className="p-10 text-center">
            <div className="text-5xl mb-4">✓</div>
            <h4 className="text-xl font-bold text-[#0A0A0A] mb-2">Inquiry sent.</h4>
            <p className="text-gray-500 mb-6">{"We'll confirm within 2 hours."}</p>
            <button onClick={onClose} className="px-6 py-3 bg-[#0A0A0A] text-white font-medium">Close</button>
          </div>
        ) : status === "error" ? (
          <div className="p-10 text-center">
            <h4 className="text-xl font-bold text-[#0A0A0A] mb-2">Something went wrong.</h4>
            <p className="text-gray-500 mb-6">Message us directly on WhatsApp.</p>
            <div className="flex flex-col gap-3">
              <a href="https://wa.me/16475753377" target="_blank" rel="noopener noreferrer"
                className="px-6 py-3 bg-[#25D366] text-white font-medium text-center">
                Message us directly
              </a>
              <button onClick={onClose} className="px-6 py-3 border border-gray-200 text-gray-600">Close</button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4">
            {/* Editable booking details */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Check In</label>
                <input type="date" value={localDateFrom} onChange={(e) => setLocalDateFrom(e.target.value)}
                  className="w-full border border-gray-200 p-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Check Out</label>
                <input type="date" value={localDateTo} onChange={(e) => setLocalDateTo(e.target.value)}
                  className="w-full border border-gray-200 p-2 text-sm" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Guests</label>
              <input type="number" min={1} value={localGuests} onChange={(e) => setLocalGuests(Math.max(1, Number(e.target.value)))}
                className="w-full border border-gray-200 p-2 text-sm" />
            </div>

            {/* Estimated total */}
            <div className="bg-gray-50 p-4 flex justify-between items-center">
              <span className="text-sm text-gray-500">
                ${listing.price} × {nights} {listing.priceUnit}{nights > 1 ? "s" : ""} × {localGuests} guest{localGuests > 1 ? "s" : ""}
              </span>
              <span className="font-bold text-[#0A0A0A]">${estimatedTotal.toLocaleString()}</span>
            </div>

            <div>
              <label className="block text-sm font-medium text-[#0A0A0A] mb-1">Full Name *</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full border border-gray-200 p-3 text-sm" placeholder="Jane Smith" />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#0A0A0A] mb-1">Email *</label>
              <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full border border-gray-200 p-3 text-sm" placeholder="jane@example.com" />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#0A0A0A] mb-1">Phone</label>
              <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full border border-gray-200 p-3 text-sm" placeholder="+1 (416) 555-0100" />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#0A0A0A] mb-1">Message (optional)</label>
              <textarea rows={2} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })}
                className="w-full border border-gray-200 p-3 text-sm resize-none" placeholder="Any specific requests..." />
            </div>

            <div className="flex gap-3 pt-2">
              <button type="submit" disabled={status === "loading"}
                className="flex-1 py-3 bg-[#0A0A0A] text-white font-medium disabled:opacity-50">
                {status === "loading" ? "Sending..." : "Send Inquiry"}
              </button>
              <button type="button" onClick={onClose} className="px-4 py-3 border border-gray-200 text-gray-600">
                Cancel
              </button>
            </div>
          <Honeypot />
</form>
        )}
      </div>
    </div>
  )
}

function ListingCard({ listing, onInquire }: { listing: Listing; onInquire: (l: Listing) => void }) {
  return (
    <div
      className="border border-gray-200 bg-white flex flex-col group"
      style={{ transition: "transform 0.2s ease, box-shadow 0.2s ease", cursor: "default" }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = "translateY(-4px)"
        e.currentTarget.style.boxShadow = "0 12px 32px rgba(0,0,0,0.1)"
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = "translateY(0)"
        e.currentTarget.style.boxShadow = "none"
      }}
    >
      <div className="relative aspect-video overflow-hidden">
        <Image src={listing.images[0]} alt={listing.title} fill className="object-cover group-hover:scale-105 transition-transform duration-500" />
        <CategoryBadge category={listing.category} />
      </div>
      <div className="p-5 flex flex-col flex-1">
        <h3 className="font-semibold text-[#0A0A0A] mb-1 leading-tight">{listing.title}</h3>
        <div className="flex items-center gap-1 text-gray-400 text-xs mb-2">
          <LocationPin />
          <span>{listing.location}</span>
        </div>
        <p className="text-sm text-gray-600 mb-4 flex-1 overflow-hidden" style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>
          {listing.description}
        </p>
        <div className="flex items-center justify-between mb-4">
          <span className="font-bold text-[#0A0A0A]">
            ${listing.price.toLocaleString()} <span className="font-normal text-gray-500 text-sm">/ {listing.priceUnit}</span>
          </span>
          <AvailabilityPill available={listing.available} />
        </div>
        <button
          onClick={() => onInquire(listing)}
          className="w-full py-2.5 bg-[#0A0A0A] text-white text-sm font-medium hover:bg-[#0A0A0A]/85 transition-colors"
        >
          Check Availability
        </button>
      </div>
    </div>
  )
}

export default function BookPage() {
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [category, setCategory] = useState("all")
  const [city, setCity] = useState("all")
  const [guests, setGuests] = useState(1)
  const [activeTab, setActiveTab] = useState("all")
  const [selectedListing, setSelectedListing] = useState<Listing | null>(null)

  const filtered = useMemo(() => {
    return listings.filter((l) => {
      if (activeTab !== "all" && l.category !== activeTab) return false
      if (city !== "all" && l.city !== city) return false
      if (guests > 1 && l.maxGuests < guests) return false
      return true
    })
  }, [activeTab, city, guests])

  return (
    <div className="min-h-screen bg-white">
      {/* Dark hero */}
      <div className="bg-[#0A0A0A] pt-32 pb-16 px-6">
        <div className="container mx-auto text-center">
          <h1 className="text-4xl md:text-6xl font-bold text-white mb-4">Book an Experience</h1>
          <p className="text-white/60 text-lg">Properties, vehicles, boats, clubs, and events across the GTA.</p>
        </div>
      </div>

      {/* Sticky search bar */}
      <div className="sticky top-16 z-40 bg-white border-b border-gray-100 shadow-sm">
        <div className="container mx-auto px-6 py-4">
          <div className="flex flex-wrap gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">From</label>
              <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)}
                className="border border-gray-200 p-2 text-sm w-36" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">To</label>
              <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)}
                className="border border-gray-200 p-2 text-sm w-36" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Category</label>
              <select value={category} onChange={(e) => { setCategory(e.target.value); setActiveTab(e.target.value) }}
                className="border border-gray-200 p-2 text-sm bg-white">
                {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">City</label>
              <select value={city} onChange={(e) => setCity(e.target.value)}
                className="border border-gray-200 p-2 text-sm bg-white">
                {CITIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Guests</label>
              <input type="number" min={1} value={guests} onChange={(e) => setGuests(Math.max(1, Number(e.target.value)))}
                className="border border-gray-200 p-2 text-sm w-20" />
            </div>
          </div>
        </div>
      </div>

      {/* Category tabs */}
      <div className="border-b border-gray-100 bg-white">
        <div className="container mx-auto px-6">
          <div className="flex gap-0 overflow-x-auto">
            {CATEGORIES.map((c) => (
              <button key={c.value} onClick={() => setActiveTab(c.value)}
                className={`px-5 py-4 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                  activeTab === c.value ? "border-[#C9A84C] text-[#0A0A0A]" : "border-transparent text-gray-500 hover:text-[#0A0A0A]"
                }`}>
                {c.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Results grid */}
      <div className="container mx-auto px-6 py-12">
        {filtered.length === 0 ? (
          <div className="text-center py-24">
            <p className="text-xl font-semibold text-[#0A0A0A] mb-2">No listings found for those filters.</p>
            <p className="text-gray-500 mb-6">Try adjusting your dates or category, or message us directly.</p>
            <a href="https://wa.me/16475753377" target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#25D366] text-white font-medium">
              Message us on WhatsApp
            </a>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((l) => <ListingCard key={l.id} listing={l} onInquire={setSelectedListing} />)}
          </div>
        )}
      </div>

      {selectedListing && (
        <InquiryModal
          listing={selectedListing}
          dateFrom={dateFrom}
          dateTo={dateTo}
          guests={guests}
          onClose={() => setSelectedListing(null)}
        />
      )}
    </div>
  )
}
