# Change record: payout guards from the kit (REQ-088, 2026-12-07)

| Migration | What | Source |
|---|---|---|
| 0073 payout guards | @almash/kit 0.16.4 `sql/airwallex-payout-guards.sql.tmpl`: Airwallex does not claim a payout while its hand To do is open; closing a payout retires that To do; a new bank account clears approvals on the old one; `app.payout_awx_no_key()` hands approved payouts back to the hand To do when no Airwallex key is set | kit 0.16.4 |

`src/server/owners.ts` calls `payout_awx_no_key` when there is no key and keeps the hand payouts running if the Airwallex run throws.
