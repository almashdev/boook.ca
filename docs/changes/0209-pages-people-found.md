# 0209: pages people found stay in search, less repeated text, smaller pictures (REQ-112)

- `app.seo_earned` (from the kit): every page with a click, or with 5 showings at average place 20 or better, is remembered for good. A trigger on the daily Search Console read fills it. Such a page stays open to search and stands in `/sitemap.xml`, also when a gate would hide it. Never one that is gone, moved, written another way or answered by a page with real listings. The list stays empty until Search Console is connected.
- In a place, only a page with one choice is offered to search ("condo rentals in Barrie"). Pages with more choices and comparisons in a place said 9 words in 10 the same as the page beside them: they stay open and linked, and are in no sitemap. Without a place nothing changed.
- The facts about a place (people, homes, languages, holidays) stand once, on `/in/<place>`. Every other page keeps the cards its own subject needs, with a link to the rest (`src/lib/seo-grid/blocks.ts`).
- The example pictures are WebP, all under 200 KB. The old addresses go to the new ones.
- Kit 0.87.1.

Backward compatible: the site before this one never asks for the list.

Test: db/tests/46_gsc_sync.sql, src/lib/seo-grid/grid.test.ts. Schema marker 0209.
