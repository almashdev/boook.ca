# 0211: every page is offered to search (REQ-112, almash REQ-134)

Owner, Dec 26: "Make sure [the reference platform] is offering every single page, then use the same rules for the other Almash builds."

- **The grid.** Every combination page says index and is in one sitemap file: 377 million pages in 7,544 files (base, places, core, deep, for, fordeep, areas), the strongest first. A file is worked out from its number; nothing is read from the database. Before: 5.4 million.
- **One address a page.** A synonym (`/stays/condominium`), a choice that chooses nothing (`/stays/condo/any-size`), "in Canada", the smaller of two entries for one town, and two places the other way round answer one permanent redirect.
- **Titles.** Each page of one place has its own title, at most 60 characters: the choice is said shorter before the place is cut (`Family.short` in `defs.ts`).
- **Listings and businesses.** Place pages (`/rentals/...`), provinces and towns under `/find`, and business pages no longer need a number of listings or facts. The settings `seo_gate_min_properties` and `seo_gate_min_facts` are gone.
- A grid page and the page with our own places for the same words are both offered; the first links to the second.
- Still out: sample listings, sign-in and private pages, the second page of a list, and the kinds Boook stopped (club tables, events, villas; owner, Dec 24).
- At most two sitemap files are made at the same time; the next request is told to come back (503 with Retry-After).
- The facts about a place (people, homes, languages, holidays) stand once, on `/in/<place>`; every other page keeps the cards its own subject needs, with a link to the rest.
- The example pictures are WebP, all under 200 KB. The old addresses go to the new ones.
- Kit 0.93.2.

Backward compatible: the site before this one reads `indexable` as missing and keeps its place pages out until it is replaced, minutes later.

Guide: none, no step changed. Two lines left Admin, Settings, Search.

Test: src/lib/seo-grid/grid.test.ts, db/tests/06_seo.sql, db/tests/58_supply.sql, and the sitemap check in the smoke run. Schema marker 0211.
