# R3 migrations: operations (0024) and the release 44 port (0025)

| Migration | What | Source |
|---|---|---|
| 0024 r3 operations | Turnover jobs for crews (checklist and photos on a phone), the deposit review driven by the crew's check-out photos, charges after the stay taken from the damage deposit hold, late check-out notices and fee, guest ID before the check-in details open, the ID purge after the stay; the crew role | reference platform 0006, 0008, 0020, 0130, 0139, 0146, 0151, 0155, 0331, 0480, re-written for stays |
| 0025 r44 port | Sales read their own leads and the open pool, never a lead another person owns; they take an open lead only for themselves (`app.lead_seen`, through `pg_temp.patch_fn` on the lead reads and writes); the hub's list follows the rule for a Sales actor. `staff_read:lead_call` reads the number on the server for a Call on the shared line (the hub's browser phone, kit 0.1.4). `staff_read:availability`: which places are free for a check-in and a check-out, with the reason (a stay, a block, a listing site feed) and the next check-in with the same nights free in 120 days, by the booking's own rule (`app.date_conflicts`) | reference platform release 44: 2790 (own leads, browser calls) and 2792 (which cars are free) |

Code: a deposit capture that the payment provider refuses now asks the provider first (kit 0.1.4 `captureChecked`): one already captured is never reported as failed. Kit 0.1.4 re-vendored (the local dash patch in `esign/pdf.ts` is gone).
