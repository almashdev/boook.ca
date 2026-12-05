# Change record: payment reminder (REQ-068, REQ-030, 2026-12-05)

| Migration | What | Source |
|---|---|---|
| 0066 payment reminder | Setting `pay_reminder_hours` (24; 0 turns it off). `app.tick_stays` sends one `payment_reminder` email to a guest whose stay is signed but unpaid after that many hours, and opens a Guest support To do (`payrem:<booking>`). Once only (booking moment). Email code `payment_reminder`, type money in notification prefs | reference platform balance reminder, re-written for stays (no instalments) |

DB test: `db/tests/47_payment_reminder.sql`. Registry gap closed: the unpaid-balance reminder.
