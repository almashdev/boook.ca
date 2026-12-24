# 0100: saved places and "Tell me when these dates open"

- A signed-in guest's saved places live on the account (`app.saved_place`, 60 at most). A visitor's list stays in the browser. `/saved` compares them side by side and is not indexed.
- A visitor can leave an email for a place and dates that are taken (`app.date_watch`, 10 an hour per address, 10 open waits per email). The minute tick (`dates-open`) sends one email when every night is free, then the wait is done. One click in the email stops all waits of that address. A signed-in guest also sees it in the app.
- The phone app has the same: hearts, the Saved places screen, filters, the free dates and the alert (`/api/m/v1/saved`, `/open-dates`, `/date-watch`).
- Taken nights are now one function (`app.listing_taken`): the listing page, the marketplace dates filter (`app.taken_slugs`) and the free dates suggestion (`app.next_open_dates`) all read it.
- `owner_cleaning_fee_to` became a public setting, so the income calculator follows the same rule as the owner's statement.
- Tax lines on a price read "HST 13%"; they read "HST 13.0#%" before. Offers already sent keep the words they were sent with.
- Closing an account removes its saved places and waits.
- Backward compatible: new tables and functions, a few patched functions; the previous image runs on this schema.
- Test: db/tests/59_saved_dates_open.sql.

## For staff
- Admin, Listings shows how many people wait for dates on each place, and the listing's page shows which dates. Free those nights and they get the email by themselves.
