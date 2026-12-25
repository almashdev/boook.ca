# Change record: only real listings, and every car on Book (2026-12-24, no migration)

- The 56 sample listings are on no page and not in the app. `src/server/public.ts` leaves them out of the list and answers 404 for their own pages. Their rows, and any request made about one, are kept.
- `/book` shows every car of the CarmaCars.ca fleet under Vehicles, from the same feed as `/cars-for-rent`. A car's button opens it on CarmaCars.ca, where it is booked. Before this, `/book` did not read the feed.
