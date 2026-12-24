# Hotfix: steady page times (REQ-119, 2026-12-24)

No migration. Pages and `/healthz` sometimes took about 20 seconds on the live site. Two weak spots in the web process are closed. Neither is proven to be the cause: the page times are measured again after the deploy.

- `src/server/fleet.ts`: the car feed read stops after 6 seconds and is shared for 30 seconds. A failed or empty read shows the last good list.
- `src/server/page-cache.ts`: at most 600 pages kept in memory, the oldest dropped first (it was 5,000, and only a full cache was ever emptied).
