# Parity gaps against CarmaCars (REQ-068)

One row per divergence found by walking each CarmaCars flow next to the Boook flow. Status: done, open (to build), kit (waits for the kit tag from the parity-kit thread), n/a (with the reason).

| CarmaCars behaviour | Boook behaviour | Fix | Status |
|---|---|---|---|
| Staff To do desk page | To dos only on Today (top 30) | `/staff/tasks`, migration 0063 | done |
| How it works page | Owner-only strip on the home page | `/how-it-works` for guests | done |
| Cancellation policy page | Sentence in FAQ and terms | `/cancellation-policy`, reads the settings rule | done |
| Guides index | Three separate guide pages | `/guides` | done |
| Link expired page | Sign-in page shows an error | `/link-expired`, noindex | done |
| Account profile page | Only inline name and phone fixes | `/account/profile` (reuses `account_fix`) | done |
| Messages inbox, unanswered, live, incidents, referral, bug reports, audit | Exist as `/staff/inbox`, `/staff/unanswered`, `/staff/now`, `/staff/issues`, `/staff/partners`, `/staff/bug`, `/admin/logs` | the parity matrix counted by name only | n/a (exist) |
| On-site search | none | kit module | kit |
| AI live chat with hand-back | assistant for staff only | kit module | kit |
| Visitor map and pulse | visitors list only | the kit ships a visitor map for the phone app only; there is no web map in it | kit |
| Portal sounds | a sound for new waiting work in the staff portal, with a mute button kept per browser | kit `AlertSound` and `MuteButton` (`src/features/portal/LiveRefresh.tsx`) | done |
| What's new | link in the staff header | built earlier | done |
| Gift cards | none | the kit has no gift card module | kit |
| Wallet stamp card | none | the kit module needs Apple certificate keys, which are not set | kit |
| Pricing rules and suggestions | `/staff/pricing`, off by default | migration 0105 | done |
| Staff daily summary, lead heat, records search and files, nightly stay checks | `/staff/daily`, `/staff/leads`, `/staff/records`, `/staff/data-checks` | migration 0106 | done |
| Crew day plan and supplies | `/staff/crew-plan`, `/staff/supplies` | migration 0107 | done |
| Deposit reviews desk | Deposit holds only on each stay page | `/staff/deposits` (read-only list with a ready flag; release stays on the stay page, money out) | done |
| Review a stay page (`/review`) | review form inside the stay page (`/account/stays/<number>#review`) | the review_request notice already links there (db/migrations/0032_r3_guest_ops.sql:765); no extra page | done |
| Two-step page | staff sign in at the hub, guests use emailed links | none | n/a (no passwords here) |
| Hiring desk | careers synced from the hub | none | n/a (central by rule) |
