"use client"

// Moved from the old app/admin/page.tsx (Listings tab). The old password gate
// and the browser-side admin key are gone: the Admin portal layout and the
// listings API now require a Supabase sign-in with the Admin role.


import { useState, useEffect, useCallback } from "react"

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
    const res = await fetch("/api/admin/listings")
    if (res.ok) setListings(await res.json())
    setLoading(false)
  }, [])

  useEffect(() => { fetchListings() }, [fetchListings])

  const handleSave = async (data: Partial<Listing>) => {
    if (data.id) {
      await fetch(`/api/admin/listings/${data.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      })
    } else {
      await fetch("/api/admin/listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      })
    }
    await fetchListings()
  }

  const handleToggleAvailable = async (listing: Listing) => {
    await fetch(`/api/admin/listings/${listing.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ available: !listing.available }),
    })
    await fetchListings()
  }

  const handleDelete = async (id: string) => {
    await fetch(`/api/admin/listings/${id}`, {
      method: "DELETE",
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

export default function ListingsPage() {
  return (
    <div className="bg-white p-6 border border-gray-200">
      <ListingsTab />
    </div>
  )
}
