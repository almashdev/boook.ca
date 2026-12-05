# Change record: Airwallex cards (REQ-064, 2026-12-05)

| Migration | What | Source |
|---|---|---|
| 0067 airwallex | `payment.provider` accepts `airwallex`; `app.payment_ref_get(uuid)` (service role only) returns the Airwallex payment id of a payment so the card page can find it | carmacars 5730 (provider value only) |

Kit re-vendored to 0.4.10. `src/server/airwallex.ts` (adapter, start, find), routes `POST /api/payments/airwallex/confirm` and `POST /api/webhooks/airwallex`, `src/features/pay/AirwallexCard.tsx` on `/pay/card/[id]` (stays and tips). Refunds, deposit holds and captures go through `adapterFor('airwallex')`. `proxy.ts` allows Airwallex only on `/pay/card/*` for the processor in use. Production defaults `PAYMENTS_PROVIDER` to airwallex; cards are off until the keys exist. Not done: refund and dispute webhook events are acknowledged only. DB test `db/tests/48_airwallex.sql`.
