# 0209: pages people found stay in search, less repeated text, smaller pictures (REQ-112)

- `app.seo_earned` (from the kit): every page with a click, or with 5 showings at average place 20 or better, is remembered for good. A trigger on the daily Search Console read fills it. Such a page stays open to search and stands in `/sitemap.xml`, also when a gate would hide it. Never one that is gone, moved, written another way or answered by a page with real listings. The list stays empty until Search Console is connected.
- Every page that was offered to search still is (owner, Dec 26: "offering every single page").
- The facts about a place (people, homes, languages, holidays) stand once, on `/in/<place>`. Every other page keeps the cards its own subject needs, with a link to the rest (`src/lib/seo-grid/blocks.ts`).
- The example pictures are WebP, all under 200 KB. The old addresses go to the new ones.
- Kit 0.87.1.

Backward compatible: the site before this one never asks for the list.

Test: db/tests/46_gsc_sync.sql, src/lib/seo-grid/grid.test.ts. Schema marker 0209.
