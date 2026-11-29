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

export async function GET(req: NextRequest) {
  if (!(await checkAuth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  return NextResponse.json(readListings())
}

export async function POST(req: NextRequest) {
  if (!(await checkAuth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const body = await req.json()
  const listings = readListings()
  const newListing = { ...body, id: body.id ?? `listing-${Date.now()}` }
  listings.push(newListing)
  writeListings(listings)
  return NextResponse.json(newListing, { status: 201 })
}
