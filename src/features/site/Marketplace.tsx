"use client"

import { useMemo, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { RequestForm } from "@/features/site/RequestForm"
import { dollars, unitLabel, type PriceUnit } from "@/lib/money"

// The /book marketplace of the existing site: same filters, tabs and cards. Listings now come from the database; each
// card links to its own page. A card with `url` opens there: a car of the
// CarmaCars fleet, which is booked on CarmaCars.ca, or a local business, which answers the request itself.
export interface Card { slug: string; category: string; title: string; location: string; market: string; description: string; price_cents: number | null; price_unit: PriceUnit; max_guests: number; images: string[]; available: boolean; url?: string; cta?: string }
const LABELS: Record<string, string> = { property: "Property", vehicle: "Vehicle", boat: "Boat", club: "Club & Lounge", event: "Event", chauffeur: "Chauffeur" }
const CITIES = [{ value: "all", label: "All Cities" }, { value: "Toronto", label: "Toronto" }, { value: "GTA", label: "GTA" }, { value: "USA", label: "USA" }]

function ListingCard({ listing, onInquire }: { listing: Card; onInquire: (l: Card) => void }) {
  return (
    <div className="border border-gray-200 bg-white flex flex-col group transition-transform duration-200 hover:-translate-y-1 hover:shadow-[0_12px_32px_rgba(0,0,0,0.1)]">
      <div className={`relative overflow-hidden ${listing.images[0] ? "aspect-video" : "h-12"}`}>
        {listing.images[0] && (listing.url ? (
          // eslint-disable-next-line @next/next/no-img-element -- a photo already sized by its own site
          <img src={listing.images[0]} alt={listing.title} loading="lazy" width={640} height={360} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
        ) : <Image src={listing.images[0]} alt={listing.title} fill sizes="(max-width: 768px) 100vw, 33vw" className="object-cover group-hover:scale-105 transition-transform duration-300" />)}
        <span className="absolute top-3 left-3 bg-[#0A0A0A]/80 text-white text-xs font-medium px-2 py-1 backdrop-blur-sm">{LABELS[listing.category] ?? listing.category}</span>
      </div>
      <div className="p-5 flex flex-col flex-1">
        <h2 className="font-semibold text-[#0A0A0A] mb-1 leading-tight text-base">{listing.url ? <a href={listing.url} rel="noopener" className="hover:text-[#C9A84C]">{listing.title}</a> : <Link href={`/book/${listing.slug}`} className="hover:text-[#C9A84C]">{listing.title}</Link>}</h2>
        <p className="text-gray-500 text-xs mb-2">{listing.location}</p>
        <p className="text-sm text-gray-600 mb-4 flex-1 line-clamp-2">{listing.description}</p>
        <div className="flex items-center justify-between mb-4">
          <span className="font-bold text-[#0A0A0A]">{listing.price_cents === null ? "Ask for the price" : <>{dollars(listing.price_cents)} <span className="font-normal text-gray-500 text-sm">/ {unitLabel(listing.price_unit)}</span></>}</span>
          {listing.price_cents !== null && <span className={`inline-block text-xs font-medium px-2.5 py-1 rounded-full ${listing.available ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-600"}`}>{listing.available ? "Available" : "Inquire"}</span>}
        </div>
        {listing.url ? <a href={listing.url} rel="noopener" className="block text-center w-full py-2.5 bg-[#0A0A0A] text-white text-sm font-medium hover:bg-[#0A0A0A]/85 transition-colors">{listing.cta}</a>
          : <button onClick={() => onInquire(listing)} className="w-full py-2.5 bg-[#0A0A0A] text-white text-sm font-medium hover:bg-[#0A0A0A]/85 transition-colors">Check Availability</button>}
      </div>
    </div>
  )
}

export function Marketplace({ listings, categories }: { listings: Card[]; categories: Array<{ id: string; label: string }> }) {
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [city, setCity] = useState("all")
  const [guests, setGuests] = useState(1)
  const [activeTab, setActiveTab] = useState("all")
  const [selected, setSelected] = useState<Card | null>(null)
  const tabs = [{ value: "all", label: "All" }, ...categories.filter((c) => listings.some((l) => l.category === c.id)).map((c) => ({ value: c.id, label: c.label }))]
  const filtered = useMemo(() => listings.filter((l) => (activeTab === "all" || l.category === activeTab) && (city === "all" || l.market === city) && (guests <= 1 || l.max_guests >= guests)), [listings, activeTab, city, guests])
  const today = new Date().toISOString().slice(0, 10)

  return (
    <>
      <div className="sticky top-16 z-40 bg-white border-b border-gray-100 shadow-sm">
        <div className="container mx-auto px-6 py-4">
          <div className="flex flex-wrap gap-3 items-end">
            <div><label htmlFor="mk-from" className="block text-xs font-medium text-gray-500 mb-1">From</label>
              <input id="mk-from" type="date" min={today} value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="border border-gray-200 p-2 text-sm w-36" /></div>
            <div><label htmlFor="mk-to" className="block text-xs font-medium text-gray-500 mb-1">To</label>
              <input id="mk-to" type="date" min={dateFrom || today} value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="border border-gray-200 p-2 text-sm w-36" /></div>
            <div><label htmlFor="mk-cat" className="block text-xs font-medium text-gray-500 mb-1">Category</label>
              <select id="mk-cat" value={activeTab} onChange={(e) => setActiveTab(e.target.value)} className="border border-gray-200 p-2 text-sm bg-white">{tabs.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select></div>
            <div><label htmlFor="mk-city" className="block text-xs font-medium text-gray-500 mb-1">City</label>
              <select id="mk-city" value={city} onChange={(e) => setCity(e.target.value)} className="border border-gray-200 p-2 text-sm bg-white">{CITIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select></div>
            <div><label htmlFor="mk-guests" className="block text-xs font-medium text-gray-500 mb-1">Guests</label>
              <input id="mk-guests" type="number" inputMode="decimal" min={1} value={guests} onChange={(e) => setGuests(Math.max(1, Number(e.target.value) || 1))} className="border border-gray-200 p-2 text-sm w-20" /></div>
          </div>
        </div>
      </div>
      <div className="border-b border-gray-100 bg-white">
        <div className="container mx-auto px-6"><div className="flex gap-0 overflow-x-auto">
          {tabs.map((c) => (
            <button key={c.value} onClick={() => setActiveTab(c.value)} aria-pressed={activeTab === c.value}
              className={`px-5 py-4 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${activeTab === c.value ? "border-[#C9A84C] text-[#0A0A0A]" : "border-transparent text-gray-500 hover:text-[#0A0A0A]"}`}>{c.label}</button>
          ))}
        </div></div>
      </div>
      <div className="container mx-auto px-6 py-12">
        {filtered.length === 0 ? (
          <div className="text-center py-24">
            <p className="text-xl font-semibold text-[#0A0A0A] mb-2">Tell us what you are looking for.</p>
            <p className="text-gray-500 mb-6">Widen the filters, or send us your dates and we will match you with a place.</p>
            <Link href="/contact" className="inline-flex items-center gap-2 px-6 py-3 bg-[#0A0A0A] text-white font-medium">Send us your dates</Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">{filtered.map((l) => <ListingCard key={l.slug} listing={l} onInquire={setSelected} />)}</div>
        )}
      </div>
      {selected && (
        <div className="fixed inset-0 z-[200] flex items-end md:items-center justify-center p-4 bg-black/60" role="dialog" aria-modal="true" aria-label={`Request ${selected.title}`} onClick={(e) => { if (e.target === e.currentTarget) setSelected(null) }}>
          <div className="bg-white w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-100 flex items-start gap-4">
              <div className="flex-1 min-w-0"><p className="font-semibold text-[#0A0A0A] truncate">{selected.title}</p><p className="text-sm text-gray-500">{selected.location}</p></div>
              <button onClick={() => setSelected(null)} aria-label="Close" className="text-gray-500 hover:text-gray-800 text-2xl leading-none flex-shrink-0">&times;</button>
            </div>
            <RequestForm listing={{ ...selected, price_cents: selected.price_cents ?? 0 }} dateFrom={dateFrom} dateTo={dateTo} guests={Math.min(guests, selected.max_guests)} onDone={() => setSelected(null)} />
          </div>
        </div>
      )}
    </>
  )
}
