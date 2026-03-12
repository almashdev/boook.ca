import { NextRequest, NextResponse } from "next/server"
import { readFileSync, existsSync } from "fs"
import { join } from "path"

const DATA_PATH = join(process.cwd(), "data", "listings.json")

function readListings() {
  if (!existsSync(DATA_PATH)) return []
  try {
    return JSON.parse(readFileSync(DATA_PATH, "utf-8"))
  } catch {
    return []
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const category = searchParams.get("category")
  const city = searchParams.get("city")
  const guests = searchParams.get("guests") ? Number(searchParams.get("guests")) : null

  let listings = readListings()

  if (category && category !== "all") {
    listings = listings.filter((l: { category: string }) => l.category === category)
  }
  if (city && city !== "all") {
    listings = listings.filter((l: { city: string }) => l.city === city)
  }
  if (guests) {
    listings = listings.filter((l: { maxGuests: number }) => l.maxGuests >= guests)
  }

  return NextResponse.json(listings)
}
