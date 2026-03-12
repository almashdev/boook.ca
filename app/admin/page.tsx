"use client"

import { useState, useEffect, useCallback } from "react"

const ADMIN_KEY = process.env.NEXT_PUBLIC_ADMIN_KEY ?? ""
const ADMIN_PASSWORD = process.env.NEXT_PUBLIC_ADMIN_PASSWORD ?? ""

type Listing = {
  id: string
  category: string
  title: string
  city: string
  price: number
  priceUnit: string
  available: boolean
  location?: string
  description?: string
  maxGuests?: number
  images?: string[]
  featured?: boolean
}

type Inquiry = {
  id: string
  submittedAt: string
  name: string
  email: string
  listingTitle: string
  dateFrom: string
  dateTo: string
  status: string
}

const STATUS_COLORS: Record<string, string> = {
  new: "#FFF9C4",
  contacted: "#E3F2FD",
  confirmed: "#E8F5E9",
  declined: "#F5F5F5",
}

const EMPTY_LISTING: Partial<Listing> = {
  category: "property",
  title: "",
  city: "Toronto",
  location: "",
  description: "",
  price: 100,
  priceUnit: "night",
  maxGuests: 2,
  available: true,
  featured: false,
}

function AuthGate({ onAuth }: { onAuth: () => void }) {
  const [pw, setPw] = useState("")
  const [error, setError] = useState(false)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (pw === ADMIN_PASSWORD) {
      sessionStorage.setItem("boook_admin", "1")
      onAuth()
    } else {
      setError(true)
    }
  }

  return (
    <div className="min-h-screen bg-[#0A0A0A] flex items-center justify-center">
      <form onSubmit={handleSubmit} className="bg-white p-10 w-full max-w-sm flex flex-col gap-4">
        <h1 className="text-xl font-bold text-[#0A0A0A]">BOOOK Admin</h1>
        <input
          type="password"
          value={pw}
          onChange={(e) => { setPw(e.target.value); setError(false) }}
          placeholder="Password"
          className="border border-gray-200 p-3 text-sm w-full"
        />
        {error && <p className="text-red-500 text-sm">Incorrect password</p>}
        <button type="submit" className="py-3 bg-[#0A0A0A] text-white font-medium">
          Enter
        </button>
      </form>
    </div>
  )
}

function ListingDrawer({
  listing,
  onClose,
  onSave,
}: {
  listing: Partial<Listing> | null
  onClose: () => void
  onSave: (data: Partial<Listing>) => Promise<void>
}) {
  const [form, setForm] = useState<Partial<Listing>>(listing ?? EMPTY_LISTING)
  const [saving, setSaving] = useState(false)

  const handleSave = async () => {
    setSaving(true)
    await onSave(form)
    setSaving(false)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50">
      <div className="bg-white w-full max-w-md h-full overflow-y-auto p-8 flex flex-col gap-5">
        <div className="flex justify-between items-center">
          <h2 className="text-lg font-bold">{form.id ? "Edit Listing" : "Add Listing"}</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-800 text-2xl leading-none">&times;</button>
        </div>

        {(["title", "location", "description"] as const).map((field) => (
          <div key={field}>
            <label className="block text-sm font-medium mb-1 capitalize">{field}</label>
            <input
              value={form[field] ?? ""}
              onChange={(e) => setForm({ ...form, [field]: e.target.value })}
              className="w-full border border-gray-200 p-2 text-sm"
            />
          </div>
        ))}

        <div>
          <label className="block text-sm font-medium mb-1">Category</label>
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            className="w-full border border-gray-200 p-2 text-sm bg-white"
          >
            {["property", "vehicle", "boat", "club", "event"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">City</label>
          <select
            value={form.city}
            onChange={(e) => setForm({ ...form, city: e.target.value })}
            className="w-full border border-gray-200 p-2 text-sm bg-white"
          >
            {["Toronto", "GTA", "USA"].map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Price</label>
            <input
              type="number"
              value={form.price}
              onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
              className="w-full border border-gray-200 p-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Price Unit</label>
            <input
              value={form.priceUnit ?? ""}
              onChange={(e) => setForm({ ...form, priceUnit: e.target.value })}
              className="w-full border border-gray-200 p-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Max Guests</label>
          <input
            type="number"
            value={form.maxGuests}
            onChange={(e) => setForm({ ...form, maxGuests: Number(e.target.value) })}
            className="w-full border border-gray-200 p-2 text-sm"
          />
        </div>

        <div className="flex gap-6">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.available ?? true}
              onChange={(e) => setForm({ ...form, available: e.target.checked })}
            />
            Available
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.featured ?? false}
              onChange={(e) => setForm({ ...form, featured: e.target.checked })}
            />
            Featured
          </label>
        </div>

        <button
          onClick={handleSave}
          disabled={saving}
          className="mt-auto py-3 bg-[#0A0A0A] text-white font-medium disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save"}
        </button>
      </div>
    </div>
  )
}

function ConfirmDialog({ message, onConfirm, onCancel }: { message: string; onConfirm: () => void; onCancel: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-white p-8 max-w-sm w-full">
        <p className="text-[#0A0A0A] mb-6">{message}</p>
        <div className="flex gap-4">
          <button onClick={onConfirm} className="flex-1 py-2 bg-red-600 text-white font-medium">Delete</button>
          <button onClick={onCancel} className="flex-1 py-2 border border-gray-200 text-gray-600">Cancel</button>
        </div>
      </div>
    </div>
  )
}

function ListingsTab() {
  const [listings, setListings] = useState<Listing[]>([])
  const [drawerListing, setDrawerListing] = useState<Partial<Listing> | null | undefined>(undefined)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const fetchListings = useCallback(async () => {
    const res = await fetch("/api/admin/listings", {
      headers: { "x-admin-key": ADMIN_KEY },
    })
    if (res.ok) setListings(await res.json())
    setLoading(false)
  }, [])

  useEffect(() => { fetchListings() }, [fetchListings])

  const handleSave = async (data: Partial<Listing>) => {
    if (data.id) {
      await fetch(`/api/admin/listings/${data.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-admin-key": ADMIN_KEY },
        body: JSON.stringify(data),
      })
    } else {
      await fetch("/api/admin/listings", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-admin-key": ADMIN_KEY },
        body: JSON.stringify(data),
      })
    }
    await fetchListings()
  }

  const handleToggleAvailable = async (listing: Listing) => {
    await fetch(`/api/admin/listings/${listing.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-admin-key": ADMIN_KEY },
      body: JSON.stringify({ available: !listing.available }),
    })
    await fetchListings()
  }

  const handleDelete = async (id: string) => {
    await fetch(`/api/admin/listings/${id}`, {
      method: "DELETE",
      headers: { "x-admin-key": ADMIN_KEY },
    })
    setDeleteId(null)
    await fetchListings()
  }

  if (loading) return <div className="py-12 text-center text-gray-400">Loading...</div>

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-lg font-semibold">Listings ({listings.length})</h2>
        <button
          onClick={() => setDrawerListing(null)}
          className="px-4 py-2 bg-[#0A0A0A] text-white text-sm font-medium"
        >
          + Add Listing
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="border-b border-gray-200">
              <th className="text-left p-3 font-medium text-gray-500">Title</th>
              <th className="text-left p-3 font-medium text-gray-500">Category</th>
              <th className="text-left p-3 font-medium text-gray-500">City</th>
              <th className="text-left p-3 font-medium text-gray-500">Price</th>
              <th className="text-left p-3 font-medium text-gray-500">Available</th>
              <th className="text-left p-3 font-medium text-gray-500">Actions</th>
            </tr>
          </thead>
          <tbody>
            {listings.map((l) => (
              <tr key={l.id} className="border-b border-gray-100 hover:bg-gray-50">
                <td className="p-3 font-medium text-[#0A0A0A]">{l.title}</td>
                <td className="p-3 capitalize text-gray-600">{l.category}</td>
                <td className="p-3 text-gray-600">{l.city}</td>
                <td className="p-3 text-gray-600">${l.price}/{l.priceUnit}</td>
                <td className="p-3">
                  <button
                    onClick={() => handleToggleAvailable(l)}
                    className={`px-2 py-1 text-xs font-medium rounded ${
                      l.available ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"
                    }`}
                  >
                    {l.available ? "Yes" : "No"}
                  </button>
                </td>
                <td className="p-3 flex gap-2">
                  <button
                    onClick={() => setDrawerListing(l)}
                    className="px-3 py-1 border border-gray-200 text-xs text-gray-600 hover:bg-gray-50"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => setDeleteId(l.id)}
                    className="px-3 py-1 border border-red-200 text-xs text-red-500 hover:bg-red-50"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {drawerListing !== undefined && (
        <ListingDrawer
          listing={drawerListing}
          onClose={() => setDrawerListing(undefined)}
          onSave={handleSave}
        />
      )}

      {deleteId && (
        <ConfirmDialog
          message="Are you sure you want to delete this listing? This cannot be undone."
          onConfirm={() => handleDelete(deleteId)}
          onCancel={() => setDeleteId(null)}
        />
      )}
    </div>
  )
}

const INQUIRY_STATUSES = ["new", "contacted", "confirmed", "declined"]

function InquiriesTab() {
  const [inquiries, setInquiries] = useState<Inquiry[]>([])
  const [loading, setLoading] = useState(true)

  const fetchInquiries = useCallback(async () => {
    const res = await fetch("/api/admin/inquiries", {
      headers: { "x-admin-key": ADMIN_KEY },
    })
    if (res.ok) setInquiries(await res.json())
    setLoading(false)
  }, [])

  useEffect(() => { fetchInquiries() }, [fetchInquiries])

  const handleStatusChange = async (id: string, status: string) => {
    await fetch(`/api/admin/inquiries/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-admin-key": ADMIN_KEY },
      body: JSON.stringify({ status }),
    })
    setInquiries((prev) => prev.map((i) => i.id === id ? { ...i, status } : i))
  }

  if (loading) return <div className="py-12 text-center text-gray-400">Loading...</div>

  return (
    <div>
      <h2 className="text-lg font-semibold mb-6">Inquiries ({inquiries.length})</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="border-b border-gray-200">
              <th className="text-left p-3 font-medium text-gray-500">Date</th>
              <th className="text-left p-3 font-medium text-gray-500">Name</th>
              <th className="text-left p-3 font-medium text-gray-500">Email</th>
              <th className="text-left p-3 font-medium text-gray-500">Listing</th>
              <th className="text-left p-3 font-medium text-gray-500">Dates</th>
              <th className="text-left p-3 font-medium text-gray-500">Status</th>
            </tr>
          </thead>
          <tbody>
            {inquiries.map((inq) => (
              <tr
                key={inq.id}
                style={{ backgroundColor: STATUS_COLORS[inq.status] ?? "#fff" }}
                className="border-b border-gray-100"
              >
                <td className="p-3 text-gray-600 whitespace-nowrap">
                  {new Date(inq.submittedAt).toLocaleDateString()}
                </td>
                <td className="p-3 font-medium text-[#0A0A0A]">{inq.name}</td>
                <td className="p-3 text-gray-600">{inq.email}</td>
                <td className="p-3 text-gray-600">{inq.listingTitle}</td>
                <td className="p-3 text-gray-600 whitespace-nowrap">
                  {inq.dateFrom ? `${inq.dateFrom} → ${inq.dateTo}` : "—"}
                </td>
                <td className="p-3">
                  <select
                    value={inq.status}
                    onChange={(e) => handleStatusChange(inq.id, e.target.value)}
                    className="border border-gray-200 p-1 text-xs bg-white rounded"
                  >
                    {INQUIRY_STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {inquiries.length === 0 && (
          <p className="text-center py-8 text-gray-400">No inquiries yet.</p>
        )}
      </div>
    </div>
  )
}

export default function AdminPage() {
  const [authed, setAuthed] = useState(false)
  const [tab, setTab] = useState<"listings" | "inquiries">("listings")

  useEffect(() => {
    if (sessionStorage.getItem("boook_admin") === "1") {
      setAuthed(true)
    }
  }, [])

  if (!authed) return <AuthGate onAuth={() => setAuthed(true)} />

  return (
    <div className="min-h-screen bg-gray-50 pt-16">
      <div className="container mx-auto px-6 py-10">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-2xl font-bold text-[#0A0A0A]">BOOOK Admin</h1>
          <button
            onClick={() => { sessionStorage.removeItem("boook_admin"); setAuthed(false) }}
            className="text-sm text-gray-500 hover:text-gray-800"
          >
            Sign out
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-0 border-b border-gray-200 mb-8">
          {(["listings", "inquiries"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-6 py-3 text-sm font-medium capitalize border-b-2 -mb-px transition-colors ${
                tab === t
                  ? "border-[#C9A84C] text-[#0A0A0A]"
                  : "border-transparent text-gray-500 hover:text-[#0A0A0A]"
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="bg-white p-6 border border-gray-100">
          {tab === "listings" ? <ListingsTab /> : <InquiriesTab />}
        </div>
      </div>
    </div>
  )
}
