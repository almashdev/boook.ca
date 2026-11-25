# 0050 Helcim card page

- What: the Helcim store (`app.helcim_intent`, `app.helcim_call` and their functions, the kit's `sql/helcim.sql.tmpl` as EJAR has it), and `helcim` added to `app.payment.provider` (it allowed only stripe, fake and manual).
- Why: owner rule 2026-11-24, cards run on Helcim only. A stay (from its offer) or a cleaner tip is paid in Helcim's card window on `/pay/card/<payment id>`; the server reads the payment again from Helcim and maps it onto `app.payment_event` (paid or failed, once per event id), as Stripe's events were. `/api/webhooks/helcim` does the same for a guest who closed the window. The guest is a Helcim customer, so the damage deposit hold is a Helcim preauth on the card kept from the stay; refunds, captures and releases go to Helcim for Helcim payments.
- Off: with no `HELCIM_API_TOKEN` or `HELCIM_VERIFIER_TOKEN`, cards are off and the offer shows the Interac e-Transfer steps. Payouts stay manual e-Transfer To dos.
- Tests: `db/tests/41_helcim.sql`.
