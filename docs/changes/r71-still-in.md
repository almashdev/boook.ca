# 0094: a place whose guest is still in is not free (almash REQ-112, reference platform REQ-1268)

- A stay past its check-out day kept only its own nights, so the next nights could be offered while the guest was still inside. Now `app.date_conflicts` counts it as taken for every later night until the stay is checked out: requests, offers, owner stays, moves and the availability page all read that one function.
- The public calendar and the channel calendar feed show the late stay as taken through tonight, a day at a time (`app.stay_until`), so a channel cannot book tonight and one missed check-out does not close the place for the season.
- A guest leaving today clashes with nothing later. Checking the stay out frees the nights at once. Staff already get "Guest still in after check-out".
- Backward compatible: one patched function; the previous image runs on this schema.
- Test: db/tests/57_still_in.sql. Schema marker 0094.

## For staff
- A place cannot be offered for later nights while a late guest is still checked in. Check the stay out first.
