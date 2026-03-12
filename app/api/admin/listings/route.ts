import { NextRequest, NextResponse } from "next/server"
import { readFileSync, writeFileSync, existsSync } from "fs"
import { join } from "path"

const DATA_PATH = join(process.cwd(), "data", "listings.json")

function checkAuth(req: NextRequest) {
  const key = req.headers.get("x-admin-key")
  return key === process.env.ADMIN_SECRET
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
  if (!checkAuth(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  return NextResponse.json(readListings())
}

export async function POST(req: NextRequest) {
  if (!checkAuth(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const body = await req.json()
  const listings = readListings()
  const newListing = { ...body, id: body.id ?? `listing-${Date.now()}` }
  listings.push(newListing)
  writeListings(listings)
  return NextResponse.json(newListing, { status: 201 })
}
