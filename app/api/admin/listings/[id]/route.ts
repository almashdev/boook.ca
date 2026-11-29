import { NextRequest, NextResponse } from "next/server"
import { readFileSync, writeFileSync, existsSync } from "fs"
import { join } from "path"
import { getAdminUser } from "@/lib/admin"
import { createClient } from "@/lib/supabase/server"

const DATA_PATH = join(process.cwd(), "data", "listings.json")

// Admin only: a Supabase sign-in with the Admin role (was a shared key sent from the browser).
async function checkAuth() {
  return (await getAdminUser(await createClient())) !== null
}

function readListings() {
  if (!existsSync(DATA_PATH)) return []
  try {
    return JSON.parse(readFileSync(DATA_PATH, "utf-8"))
  } catch {
    return []
  }
}

function writeListings(data: unknown[]) {
  writeFileSync(DATA_PATH, JSON.stringify(data, null, 2), "utf-8")
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await checkAuth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await params
  const body = await req.json()
  const listings = readListings() as Record<string, unknown>[]
  const idx = listings.findIndex((l) => l.id === id)
  if (idx === -1) return NextResponse.json({ error: "Not found" }, { status: 404 })
  listings[idx] = { ...listings[idx], ...body }
  writeListings(listings)
  return NextResponse.json(listings[idx])
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await checkAuth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await params
  let listings = readListings() as Record<string, unknown>[]
  const before = listings.length
  listings = listings.filter((l) => l.id !== id)
  if (listings.length === before) return NextResponse.json({ error: "Not found" }, { status: 404 })
  writeListings(listings)
  return NextResponse.json({ success: true })
}
