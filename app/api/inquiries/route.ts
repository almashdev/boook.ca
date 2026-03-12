import { NextRequest, NextResponse } from "next/server"
import { readFileSync, writeFileSync, existsSync } from "fs"
import { join } from "path"

const DATA_PATH = join(process.cwd(), "data", "inquiries.json")

function readInquiries() {
  if (!existsSync(DATA_PATH)) {
    writeFileSync(DATA_PATH, "[]", "utf-8")
    return []
  }
  try {
    return JSON.parse(readFileSync(DATA_PATH, "utf-8"))
  } catch {
    return []
  }
}

function writeInquiries(data: unknown[]) {
  writeFileSync(DATA_PATH, JSON.stringify(data, null, 2), "utf-8")
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { name, email, listingId, listingTitle, phone, dateFrom, dateTo, guests, message } = body

    if (!name || !email) {
      return NextResponse.json({ error: "name and email are required" }, { status: 400 })
    }

    const inquiries = readInquiries()
    const newInquiry = {
      id: Date.now().toString(),
      submittedAt: new Date().toISOString(),
      status: "new",
      listingId,
      listingTitle,
      name,
      email,
      phone: phone ?? "",
      dateFrom: dateFrom ?? "",
      dateTo: dateTo ?? "",
      guests: guests ?? 1,
      message: message ?? "",
    }

    inquiries.push(newInquiry)
    writeInquiries(inquiries)

    return NextResponse.json({ success: true })
  } catch (err) {
    console.error("POST /api/inquiries error:", err)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
