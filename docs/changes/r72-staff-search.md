# 0140: staff search, today's occupancy, and crew open their own pages

- `app.s_search` (door read `search`): one box finds stays, guests, places, owners and leads by name, stay number, email, a whole phone number or its last 4 digits. Phones come back masked to the last 4. Sales find only the leads they may open. Crew are refused.
- `app.s_occupancy` (door read `occupancy`): today's check-ins and check-outs, guests in house, and the places free tonight (through `app.date_conflicts`, so a late guest keeps a place taken).
- Crew could not open Check-ins and My pay: the door's list of calls for a crew member lacked `checkin_queue`, `checkin_visit`, `checkin` and `my_pay`, so the pages showed the crash screen. The four are added. The check-in functions already admitted crew (the queue lists every visit, as for Operations); My pay reads only the person's own.
- Backward compatible: two new functions and one patched function; the previous image runs on this schema.
- Test: db/tests/59_staff_search.sql. Schema marker 0140.

## For staff
- The menu has 7 groups, a search box, and on a phone a bar with your four main pages.
- Settings are grouped by topic, each with its own Save.
