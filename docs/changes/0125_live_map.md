# 0125: the Live map (REQ-112)

- **Visitors** opens with a street map for Admin, Sales and Guest support: who is on the site now, today and in the last 7 days, with the leads and stays of the last 7 days. It updates by itself. The list of the last 24 hours and Lens stay below.
- **The visits** come from the public pages (`POST /api/visit`): opened, still open every 45 seconds, closed. Bots, staff browsers and private pages are left out. Nothing is stored in the browser.
- **What a pin says:** the town, the page, how the person found us, and what was asked for. No name, email, phone, network address or amount. A place is rounded to about 1 km and a visit goes after 8 days (job `visit-purge`).
- **A stay** stands at the middle of its place's town, never the address. A request that waits for an answer counts as a lead.
- **The Visitors list refreshes on a new visit.** Before this it never did. A visit refreshes that page only: `app.live_state()` leaves the visits out, and the page asks for them itself.
- **Accents:** a city with an accent (Montréal) is stored and shown right in the list too.
- **The hub** reads the same map at `GET /internal/v1/live-map` (Admins).
- **Privacy policy:** a line on the area a visit comes from.
- **Phone app:** the Visitors page keeps its list. The street map needs Expo 58; the app is on Expo 54.

Changed function: `app.live_state()`, one condition.

Migration: db/migrations/0125_live_map.sql
Test: db/tests/60_live_map.sql, tests/smoke/run.ts; the kit.
