# 0280: invoices to anyone, and gift cards

- Finance writes an invoice to any person or company (a partner can be picked), sends it, and records what came in or went back. The person gets a private page with the e-Transfer steps. No card payment.
- A gift card is ordered on `/gift-cards` and paid like an invoice. It works only after a person in Finance recorded the money. The code goes out by email on the day the buyer picked.
- A guest types the code on the offer page of a signed stay. The stay and the card are locked first, so the same money is never used twice. A refund of that payment goes back on the card.
- Money reports count a gift card when it is sold, the books when it is used. The bank email of an invoice always waits for a person.
- OFF until an Admin turns them on: `gift_cards`, `invoice_reminders`. Invoices says how many people would get a reminder.
- Each use of a gift card has its own reference, so each can be refunded. Money sent back before the code goes out changes that email, or stops it.
- Test: db/tests/99_zzzzzzz_invoices_gift_cards.sql, src/lib/invoice.test.ts, src/server/mobile/invoice-doc.test.ts

REQ-150. Requested by the owner.
