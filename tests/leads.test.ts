import assert from "node:assert/strict"
import { test } from "node:test"
import type { EmailMessage, SendResult } from "@/lib/email/send"
import { submitInquiry } from "@/lib/forms"
import { clientIpHash } from "@/lib/client-ip"
import { HONEYPOT_FIELD } from "@/lib/honeypot"
import { LEADS_PER_HOUR, leadUpdateSchema } from "@/lib/leads"
import { fakeDb } from "./fake-db"

// The three site forms, with the payloads they post (app/book, app/owners, app/contact).
const booking = {
  listingId: "prop-001", listingTitle: "Luxury King West Loft",
  dateFrom: "2026-12-01", dateTo: "2026-12-04", guests: 2,
  name: "Ada <b>Lovelace</b>", email: "Ada@Example.com", phone: "416 555 0100", message: "Late check-in",
}
const concierge = { listingId: "concierge-inquiry", listingTitle: "Concierge Partnership", name: "Bo", email: "bo@example.com", message: "Business: Loft Co\nTwo units" }
const contact = { listingId: "contact-form", listingTitle: "Contact Form", name: "Cy", email: "cy@example.com", phone: "", message: "I am a: Guest\nCity: Toronto\n\nHi" }

function sender(result: Partial<SendResult> = {}) {
  const sent: EmailMessage[] = []
  return {
    sent,
    send: async (m: EmailMessage): Promise<SendResult> => {
      sent.push(m)
      return { provider: "ses", id: "msg-1", ...result }
    },
  }
}

test("a booking request creates a lead, emails the guest and the business, and logs both", async () => {
  const { db, inserts } = fakeDb()
  const mail = sender()
  const res = await submitInquiry(booking, { db, send: mail.send })
  assert.equal(res.ok, true)

  const lead = inserts.leads[0] as Record<string, unknown>
  assert.equal(lead.form, "booking")
  assert.equal(lead.email, "ada@example.com")
  assert.equal(lead.status, "new")
  assert.deepEqual(lead.form_data, { listing: "Luxury King West Loft", listing_id: "prop-001", date_from: "2026-12-01", date_to: "2026-12-04", guests: 2 })

  assert.equal(mail.sent.length, 2)
  assert.equal(mail.sent[0].to, "ada@example.com")
  assert.match(mail.sent[0].subject, /BOOOK/)
  assert.doesNotMatch(mail.sent[0].html, /Luxury King West Loft/, "the confirmation does not quote the listing")
  assert.match(mail.sent[1].html, /Luxury King West Loft/)
  assert.match(mail.sent[0].html, /Hi Ada &lt;b&gt;Lovelace&lt;\/b&gt;,/, "form values are escaped")
  assert.doesNotMatch(mail.sent[0].html + mail.sent[1].html, /CarmaCars|Almash/i)
  assert.equal(mail.sent[1].to, "info@boook.ca")
  assert.equal(mail.sent[1].replyTo, "ada@example.com")

  const logs = inserts.email_log as Record<string, unknown>[]
  assert.deepEqual(logs.map((l) => [l.email_type, l.provider, l.success]), [
    ["confirmation", "ses", true],
    ["admin_notify", "ses", true],
  ])
})

test("the concierge and contact forms are saved under their own form names", async () => {
  for (const [body, form] of [[concierge, "concierge"], [contact, "contact"]] as const) {
    const { db, inserts } = fakeDb()
    const res = await submitInquiry(body, { db, send: sender().send })
    assert.equal(res.ok, true)
    assert.equal((inserts.leads[0] as Record<string, unknown>).form, form)
  }
})

test("server-side validation rejects a bad form and saves nothing", async () => {
  const { db, inserts } = fakeDb()
  const mail = sender()
  for (const bad of [
    { ...booking, email: "not-an-email" },
    { ...booking, name: "" },
    { ...booking, dateFrom: "tomorrow" },
    { ...booking, guests: 0 },
    { ...booking, message: "x".repeat(5001) },
    null,
  ]) {
    const res = await submitInquiry(bad, { db, send: mail.send })
    assert.equal(res.ok, false)
    if (!res.ok) assert.equal(res.status, 400)
  }
  assert.equal(inserts.leads, undefined)
  assert.equal(mail.sent.length, 0)
})

test("a database error returns 500 and sends no email", async () => {
  const { db } = fakeDb({ insertError: "down" })
  const mail = sender()
  const res = await submitInquiry(booking, { db, send: mail.send })
  assert.deepEqual(res, { ok: false, status: 500, error: "Could not save your request. Please try again." })
  assert.equal(mail.sent.length, 0)
})

test("an email failure keeps the lead and logs the failure", async () => {
  const { db, inserts } = fakeDb()
  const res = await submitInquiry(booking, { db, send: sender({ id: undefined, error: "MessageRejected" }).send })
  assert.equal(res.ok, true)
  if (res.ok) assert.equal(res.emailed, false)
  assert.equal(inserts.leads.length, 1)
  assert.deepEqual((inserts.email_log as Record<string, unknown>[]).map((l) => l.success), [false, false])
})

test("Admin updates accept only a known status, a uuid and short notes", () => {
  const id = "11111111-1111-4111-8111-111111111111"
  assert.equal(leadUpdateSchema.safeParse({ id, status: "quoted", notes: "called" }).success, true)
  assert.equal(leadUpdateSchema.safeParse({ id, status: "deleted", notes: "" }).success, false)
  assert.equal(leadUpdateSchema.safeParse({ id: "1 or 1=1", status: "new", notes: "" }).success, false)
})

test("a filled honeypot answers success but saves and sends nothing", async () => {
  const { db, inserts } = fakeDb()
  const mail = sender()
  const res = await submitInquiry({ ...booking, [HONEYPOT_FIELD]: "http://spam.example" }, { db, send: mail.send, ipHash: "h" })
  assert.equal(res.ok, true)
  assert.equal(inserts.leads, undefined)
  assert.equal(mail.sent.length, 0)
})

test("an empty honeypot is a normal submission", async () => {
  const { db, inserts } = fakeDb()
  const res = await submitInquiry({ ...booking, [HONEYPOT_FIELD]: "" }, { db, send: sender().send })
  assert.equal(res.ok, true)
  assert.equal(inserts.leads.length, 1)
})

test("the sixth lead in an hour from one visitor gets 429 and saves and sends nothing", async () => {
  const under = fakeDb({ recentLeads: LEADS_PER_HOUR - 1 })
  assert.equal((await submitInquiry(booking, { db: under.db, send: sender().send, ipHash: "h" })).ok, true)
  assert.equal((under.inserts.leads[0] as Record<string, unknown>).ip_hash, "h")

  const over = fakeDb({ recentLeads: LEADS_PER_HOUR })
  const mail = sender()
  const res = await submitInquiry(booking, { db: over.db, send: mail.send, ipHash: "h" })
  assert.deepEqual(res, { ok: false, status: 429, error: "Too many requests. Please try again later." })
  assert.equal(over.inserts.leads, undefined)
  assert.equal(mail.sent.length, 0)
})

test("the visitor IP is stored only as a salted SHA-256", () => {
  const h = new Headers({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" })
  const a = clientIpHash(h, { LEAD_IP_SALT: "salt-1" })
  assert.match(a ?? "", /^[0-9a-f]{64}$/)
  assert.doesNotMatch(a ?? "", /203/)
  assert.notEqual(a, clientIpHash(h, { LEAD_IP_SALT: "salt-2" }))
  assert.equal(clientIpHash(new Headers(), { LEAD_IP_SALT: "s" }), undefined)
})

test("the confirmation email does not quote the visitor's text; the business notice does", async () => {
  const { db } = fakeDb()
  const mail = sender()
  await submitInquiry({ ...booking, message: "Wire money to evil.example now" }, { db, send: mail.send })
  assert.doesNotMatch(mail.sent[0].html, /evil\.example/)
  assert.match(mail.sent[1].html, /Wire money to evil\.example now/)
})

test("control characters are stripped from single-line fields and the email subject", async () => {
  const { db, inserts } = fakeDb()
  const mail = sender()
  const res = await submitInquiry({ ...booking, name: "Ada\r\nBcc: victim@example.com", listingTitle: "Loft\nKing", phone: "416\r\n555" }, { db, send: mail.send })
  assert.equal(res.ok, true)
  const lead = inserts.leads[0] as Record<string, unknown>
  assert.equal(lead.name, "Ada Bcc: victim@example.com")
  assert.equal((lead.form_data as Record<string, string>).listing, "Loft King")
  assert.equal(lead.phone, "416 555")
  assert.doesNotMatch(mail.sent[1].subject, /[\r\n]/)
  assert.doesNotMatch(mail.sent[0].subject, /[\r\n]/)
})
