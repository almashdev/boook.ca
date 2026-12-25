# 0158: one list of everything to book (REQ-125)

- `app.browse(p)`: filters, counts, orders and pages the local businesses together with our own listings and the partner's cars, which the server passes in. A missing fact is counted as "untold" and never guessed.
- Order: one of each kind in turn, twice, those with a photo within 200 km first, then steps of 25 km from Toronto, one of each kind in turn, six of a kind in a step.
- `/book` and the app's list read the same answer (`src/server/browse.ts`, `GET /api/m/v1/book`). The filters are the kit's `@almash/kit/browse`.
- Gone: `/api/open-dates` and the old marketplace component. An old `?category=` address opens the whole list.
- Tests: db/tests/69_browse.sql, src/lib/browse.test.ts, tests/smoke/run.ts. Schema marker 0158.
