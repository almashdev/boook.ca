// This site's forms: server-side validation and the confirmation words.
// The booking request (app/book), the concierge form (app/owners) and the
// contact form (app/contact) all post to /api/inquiries.
import { z } from "zod"
import { isHoneypotFilled } from "@/lib/honeypot"
import { saveLead, type ConfirmationWords, type LeadDeps, type LeadResult } from "@/lib/leads"
import { stripControl } from "@/lib/text"

/** A single-line field: control characters become spaces before validation. */
const line = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((v) => (typeof v === "string" ? stripControl(v) : v), schema)
const optionalText = (max: number) => line(z.string().trim().max(max).optional().default(""))
const optionalDate = line(z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date")]).optional().default(""))

export const inquirySchema = z.object({
  name: line(z.string().trim().min(1, "Name is required").max(200)),
  email: line(z.string().trim().toLowerCase().email("Enter a valid email").max(254)),
  phone: optionalText(40),
  listingId: optionalText(100),
  listingTitle: optionalText(200),
  dateFrom: optionalDate,
  dateTo: optionalDate,
  guests: z.coerce.number().int().min(1).max(100).optional().default(1),
  message: z.string().trim().max(5000).optional().default(""),
})

function formName(listingId: string): "contact" | "concierge" | "booking" {
  if (listingId === "contact-form") return "contact"
  if (listingId === "concierge-inquiry") return "concierge"
  return "booking"
}

export async function submitInquiry(body: unknown, deps: LeadDeps): Promise<LeadResult> {
  if (isHoneypotFilled(body)) return { ok: true, id: "", emailed: false }
  const parsed = inquirySchema.safeParse(body)
  if (!parsed.success) {
    return { ok: false, status: 400, error: parsed.error.issues[0]?.message ?? "Invalid form" }
  }
  const f = parsed.data
  const form = formName(f.listingId)
  const formData: Record<string, unknown> =
    form === "booking"
      ? { listing: f.listingTitle, listing_id: f.listingId, date_from: f.dateFrom, date_to: f.dateTo, guests: f.guests }
      : {}
  return saveLead(
    { form, name: f.name, email: f.email, phone: f.phone, message: f.message, form_data: formData },
    words(form),
    deps
  )
}

function words(form: "contact" | "concierge" | "booking"): ConfirmationWords {
  if (form === "booking") {
    return {
      subject: "We received your booking request | BOOOK",
      intro: "Thanks for your booking request. We will confirm availability within 2 hours during business hours.",
      outro: "If you want to change your dates or guests, reply to this email.",
      cta: "Browse more stays",
    }
  }
  if (form === "concierge") {
    return {
      subject: "We received your concierge inquiry | BOOOK",
      intro: "Thanks for your interest in partnering with BOOOK. We have your details and will be in touch within 2 hours during business hours.",
      outro: "We manage properties, vehicles, boats, clubs and events across Toronto, the GTA and US markets. Reply to this email to add anything.",
      cta: "Visit boook.ca",
    }
  }
  return {
    subject: "We received your message | BOOOK",
    intro: "Thanks for contacting BOOOK. We have your message and respond within 2 hours during business hours.",
    outro: "If you want to add anything, reply to this email.",
    cta: "Visit boook.ca",
  }
}
