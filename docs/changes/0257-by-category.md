# 0257: pick a kind, we pick the place

A guest who does not want to compare hundreds of listings picks a kind, a place and days. We pick the listing with the lowest price that fits and open its page with the days filled in.

- Kinds: hotel or motel, cottage or cabin, condo or apartment, bed and breakfast, motor boat or sailboat, canoe or kayak, jet ski, car with a driver (`app.pick_kinds`). A car is picked on CarmaCars.ca, where every car is booked.
- Only a live listing with a price, in season, free on those days and large enough is picked. An hourly price counts as four hours for a day, so an hour never looks cheaper than a day.
- The guest sees the price before the request. The request keeps the kind and that price: when the first one cannot do it, the next one asked is of the same kind and at most a quarter dearer. With none left a person helps.
- A kind with nothing to book near Toronto says so on the site, and Sales gets one To do a month for it, which closes by itself.
- On the site (home page, /pick), in the app (the same screens) and on the staff page Local businesses. No new email: the request emails name the listing and the days already.
- Migrations 0257 (the kinds and the pick) and 0258 (the guides). Kit 0.118.0.
- Test: db/tests/99_zzz_by_category.sql, src/lib/pick.test.ts, src/server/mobile/listings-doc.test.ts

REQ-148. Requested by the owner.
