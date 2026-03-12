"use client"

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
      className={`inline-block text-xs font-medium px-2 py-1 rounded-full ${
        available
          ? "bg-green-100 text-green-700"
          : "bg-gray-100 text-gray-500"
      }`}
    >
      {available ? "Available" : "Inquire"}
    </span>
  )
}

function CategoryBadge({ category }: { category: string }) {
  const map: Record<string, string> = {
    property: "Property",
    vehicle: "Vehicle",
    boat: "Boat",
    club: "Club & Lounge",
    event: "Event",
  }
  return (
    <span className="absolute top-3 left-3 bg-[#0A0A0A]/80 text-white text-xs font-medium px-2 py-1 backdrop-blur-sm">
      {map[category] ?? category}
    </span>
  )
}

type InquiryForm = {
  name: string
  email: string
  phone: string
  message: string
}

function InquiryModal({
  listing,
  dateFrom,
  dateTo,
  guests,
  onClose,
}: {
  listing: Listing
  dateFrom: string
  dateTo: string
  guests: number
  onClose: () => void
}) {
  const [form, setForm] = useState<InquiryForm>({ name: "", email: "", phone: "", message: "" })
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle")

  const nights =
    dateFrom && dateTo
      ? Math.max(
          1,
          Math.round((new Date(dateTo).getTime() - new Date(dateFrom).getTime()) / 86400000)
        )
      : 1
  const total = listing.price * nights * guests

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setStatus("loading")
    try {
      const res = await fetch("/api/inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listingId: listing.id,
          listingTitle: listing.title,
          dateFrom,
          dateTo,
          guests,
          ...form,
        }),
      })
      if (res.ok) {
        setStatus("success")
      } else {
        setStatus("error")
      }
    } catch {
      setStatus("error")
    }
  }

  return (
    <div className="fixed inset-0 z-[200] flex items-end md:items-center justify-center bg-black/50 p-4">
      <div
        className="bg-white w-full max-w-lg max-h-[90vh] overflow-y-auto"
        style={{ animation: "slideUp 0.3s ease-out" }}
      >
        <style>{`
          @keyframes slideUp {
            from { transform: translateY(40px); opacity: 0; }
            to { transform: translateY(0); opacity: 1; }
          }
        `}</style>

        <div className="p-6 border-b border-gray-100 flex gap-4">
          <div className="relative w-20 h-14 flex-shrink-0 overflow-hidden">
            <Image src={listing.images[0]} alt={listing.title} fill className="object-cover" />
          </div>
          <div>
            <h3 className="font-semibold text-[#0A0A0A]">{listing.title}</h3>
            <p className="text-sm text-gray-500">{listing.location}</p>
          </div>
        </div>

        {status === "success" ? (
          <div className="p-8 text-center">
            <div className="text-4xl mb-4">✓</div>
            <h4 className="text-xl font-bold text-[#0A0A0A] mb-2">Inquiry sent.</h4>
            <p className="text-gray-500 mb-6">{"We'll confirm within 2 hours."}</p>
            <button
              onClick={onClose}
              className="px-6 py-3 bg-[#0A0A0A] text-white font-medium"
            >
              Close
            </button>
          </div>
        ) : status === "error" ? (
          <div className="p-8 text-center">
            <h4 className="text-xl font-bold text-[#0A0A0A] mb-2">Something went wrong.</h4>
            <p className="text-gray-500 mb-6">Message us on WhatsApp instead.</p>
            <div className="flex flex-col gap-3">
              <a
                href="https://wa.me/14161234567"
                target="_blank"
                rel="noopener noreferrer"
                className="px-6 py-3 bg-[#25D366] text-white font-medium text-center"
              >
                Message on WhatsApp
              </a>
              <button onClick={onClose} className="px-6 py-3 border border-gray-200 text-gray-600">
                Close
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4">
            <div className="bg-gray-50 p-4 text-sm">
              <div className="flex justify-between mb-1">
                <span className="text-gray-500">Dates</span>
                <span className="font-medium">{dateFrom || "—"} → {dateTo || "—"}</span>
              </div>
              <div className="flex justify-between mb-1">
                <span className="text-gray-500">Guests</span>
                <span className="font-medium">{guests}</span>
              </div>
              <div className="flex justify-between border-t border-gray-200 pt-2 mt-2">
                <span className="text-gray-500">Estimated Total</span>
                <span className="font-bold text-[#0A0A0A]">
                  ${total.toLocaleString()} {listing.priceUnit && `/ ${nights > 1 ? `${nights} nights` : listing.priceUnit}`}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-[#0A0A0A] mb-1">Full Name *</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full border border-gray-200 p-3 text-sm"
                placeholder="Jane Smith"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#0A0A0A] mb-1">Email *</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full border border-gray-200 p-3 text-sm"
                placeholder="jane@example.com"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#0A0A0A] mb-1">Phone</label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full border border-gray-200 p-3 text-sm"
                placeholder="+1 (416) 555-0100"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#0A0A0A] mb-1">Message (optional)</label>
              <textarea
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
                rows={3}
                className="w-full border border-gray-200 p-3 text-sm resize-none"
                placeholder="Any specific requests..."
              />
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="submit"
                disabled={status === "loading"}
                className="flex-1 py-3 bg-[#0A0A0A] text-white font-medium disabled:opacity-50"
              >
                {status === "loading" ? "Sending..." : "Submit Inquiry"}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-3 border border-gray-200 text-gray-600"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

function ListingCard({
  listing,
  onInquire,
}: {
  listing: Listing
  onInquire: (l: Listing) => void
}) {
  return (
    <div className="border border-gray-200 bg-white flex flex-col">
      <div className="relative aspect-video overflow-hidden">
        <Image
          src={listing.images[0]}
          alt={listing.title}
          fill
          className="object-cover hover:scale-105 transition-transform duration-500"
        />
        <CategoryBadge category={listing.category} />
      </div>
      <div className="p-5 flex flex-col flex-1">
        <div className="flex items-start justify-between gap-2 mb-1">
          <h3 className="font-semibold text-[#0A0A0A] leading-tight">{listing.title}</h3>
          <AvailabilityPill available={listing.available} />
        </div>
        <p className="text-sm text-gray-500 mb-2">{listing.location}</p>
        <p className="text-sm text-gray-600 line-clamp-2 mb-4 flex-1">{listing.description}</p>
        <div className="flex items-center justify-between">
          <span className="font-bold text-[#0A0A0A]">
            ${listing.price.toLocaleString()} <span className="font-normal text-gray-500 text-sm">/ {listing.priceUnit}</span>
          </span>
          <button
            onClick={() => onInquire(listing)}
            className="px-4 py-2 bg-[#0A0A0A] text-white text-sm font-medium hover:bg-[#0A0A0A]/90 transition-colors"
          >
            Check Availability
          </button>
        </div>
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
      return true
    })
  }, [activeTab, city])

  const handleSearch = () => {
    // Date filtering skipped for mock data (no unavailableDates)
    // Category and city already applied via useMemo
  }

  return (
    <div className="min-h-screen bg-white pt-20">
      {/* Sticky Search Bar */}
      <div className="sticky top-16 z-40 bg-white border-b border-gray-100 shadow-sm">
        <div className="container mx-auto px-6 py-4">
          <div className="flex flex-wrap gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">From</label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="border border-gray-200 p-2 text-sm w-36"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">To</label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="border border-gray-200 p-2 text-sm w-36"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="border border-gray-200 p-2 text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">City</label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="border border-gray-200 p-2 text-sm"
              >
                {CITIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Guests</label>
              <input
                type="number"
                min={1}
                value={guests}
                onChange={(e) => setGuests(Math.max(1, Number(e.target.value)))}
                className="border border-gray-200 p-2 text-sm w-20"
              />
            </div>
            <button
              onClick={handleSearch}
              className="px-6 py-2 bg-[#0A0A0A] text-white text-sm font-medium hover:bg-[#0A0A0A]/90 transition-colors"
            >
              Search
            </button>
          </div>
        </div>
      </div>

      {/* Category Tab Strip */}
      <div className="border-b border-gray-100 bg-white">
        <div className="container mx-auto px-6">
          <div className="flex gap-0 overflow-x-auto">
            {CATEGORIES.map((c) => (
              <button
                key={c.value}
                onClick={() => setActiveTab(c.value)}
                className={`px-5 py-4 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                  activeTab === c.value
                    ? "border-[#C9A84C] text-[#0A0A0A]"
                    : "border-transparent text-gray-500 hover:text-[#0A0A0A]"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Results Grid */}
      <div className="container mx-auto px-6 py-12">
        {filtered.length === 0 ? (
          <div className="text-center py-24">
            <p className="text-xl font-semibold text-[#0A0A0A] mb-4">
              Nothing available for those dates.
            </p>
            <a
              href="https://wa.me/14161234567"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#25D366] text-white font-medium"
            >
              Message us directly
            </a>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((listing) => (
              <ListingCard
                key={listing.id}
                listing={listing}
                onInquire={setSelectedListing}
              />
            ))}
          </div>
        )}
      </div>

      {/* Inquiry Modal */}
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
