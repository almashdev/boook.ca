# Change record: cross-sell QR (REQ-026, 2026-12-06)

| Migration | What | Source |
|---|---|---|
| 0069 cross sell qr | Table `app.referral_event` (scan and click per property), settings `partner_cars_url`, `partner_boats_url`, `partner_tickets_url`, `partner_chauffeur_url`, functions `referral_scan`, `referral_click`, `owner_referrals`, `s_referrals`, staff door `referrals` | New (no reference row) |

DB test: `db/tests/50_cross_sell_qr.sql`.
