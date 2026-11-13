import { NextRequest, NextResponse } from "next/server"
import { readFileSync, writeFileSync, existsSync } from "fs"
import { join } from "path"

const DATA_PATH = join(process.cwd(), "data", "inquiries.json")

function checkAuth(req: NextRequest) {
  const key = req.headers.get("x-admin-key")
  return key === process.env.ADMIN_SECRET
}

function readInquiries() {
  if (!existsSync(DATA_PATH)) return []
  try {
    return JSON.parse(readFileSync(DATA_PATH, "utf-8"))
  } catch {
    return []
  }
}

function writeInquiries(data: unknown[]) {
  writeFileSync(DATA_PATH, JSON.stringify(data, null, 2), "utf-8")
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!checkAuth(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await params
  const body = await req.json()
  const inquiries = readInquiries() as Record<string, unknown>[]
  const idx = inquiries.findIndex((i) => i.id === id)
  if (idx === -1) return NextResponse.json({ error: "Not found" }, { status: 404 })
  inquiries[idx] = { ...inquiries[idx], ...body }
  writeInquiries(inquiries)
  return NextResponse.json(inquiries[idx])
}
