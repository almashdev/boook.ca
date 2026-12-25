# 0154: complete listing pages (REQ-122)

- New here: no reference row covers local businesses. The order of a page follows the reference platform's page of one item: photos, price, calendar, details, who it is, how it works, similar ones.
- `supply_details`: what an owner states about one listing (check-in, check-out, shortest stay or booking, season, house rules), stored in `supply_item.details` with the same keys as the facts of a website, so `factLines` of the kit words both. What the owner states wins.
- `supply_complete`: seven things a visitor looks for, there or not: 3 photos, price, a description of 60 letters, people, times or season, house rules, about. The desk shows the percentage and what to add first.
- `supply_answers`: the middle time to a yes or no over the last ten answers, from three answers on.
- `supply_page` gives since when, how it answers, and `calendar`: true only when the owner manages the page and there is one of the thing, or days were closed. Otherwise the page says that the free days are not known, and the visitor still picks dates.
- `supply_in_season`: a stated season (May to October) refuses days outside it, and the calendar says the months.
- `supply_request_new` refuses a closed day (also for one of several), fewer nights than the owner's shortest stay and more people than fit. `supply_chase` passes over a stay whose shortest stay is longer.
- `supply_item_save` keeps the day a price was stated, and keeps the details when a form does not send them.
- `listing_page` gives since when, and if BOOOK manages the place for an owner: never who.
- Site: `src/features/supply/ask.tsx` (one form, a calendar for each item), `page-words.ts` (the words for site and app), `src/features/site/PageParts.tsx`. Photo viewers of site and app have one `onOpen` hook.
- App: `PhotoGallery`, `MonthDays` and `RangeDays` (the one calendar grid), a bar at the foot (`Screen ask`).
- Backward compatible: patched functions add keys and three functions; no table changes.
- Test: db/tests/67_full_pages.sql, src/features/supply/page-words.test.ts. Schema marker 0154. 0155 is the guide content.

## For staff
- A visitor asks what a business costs and its page has no price: say that we ask for it with their dates.
