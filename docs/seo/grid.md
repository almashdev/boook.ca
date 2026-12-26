---
name: SEO grid
description: How the BOOOK SEO grid is built, counted, gated and sent to search engines (REQ-024)
---
# SEO grid (REQ-024, platform REQ-071)

Code: `src/lib/seo-grid` (`engine.ts` is the same file in every Almash brand, `defs.ts` holds this brand's dimensions, `places.ts` reads the shared world place set).

- Families (REQ-025): `/stays` (14 types x 6 sizes x 7 lengths x 20 amenities), `/boats` (15 boat and jet ski types x 5 group sizes x 6 trips x 11 extras), `/cars` (14 x 6 x 10), `/car-models` (48 makes and models x 6 x 10), `/chauffeur` (8 x 7 x 5 x 6), `/host` (supply side, REQ-027: 43 asset types x 5 topics, no occasions, linked openly to the guest side); 6 occasions (use cases) multiply every family but `/host`. Pairs that do not exist (a tiny home with 4 bedrooms, a canoe for 26) have no page and redirect to the wider one. Tickets, management and large homes were removed on Dec 25 2026: `retired.ts` sends each address to the nearest page in one step.
- Address grammar: `/stays/<type>/<bedrooms>/<stay length>/<amenity>[/for/<use case>][/in/<place>]` (any prefix of the four), `/compare/<group>/<a>-vs-<b>`, `/compare/areas/<place>/vs/<place>`, `/for/<use case>[/in/<place>]`, `/in/<place>`. An item may be written as one of its synonyms (noindex, canonical on the plain name).
- Places: `@almash/kit/world-places` (GeoNames CC BY 4.0, OpenStreetMap ODbL for Canadian neighbourhoods), data files in `packages/kit/data/world-places`, read at run time (traced into the standalone build by `next.config.ts`). 265,613 places today (kit 0.4.8; 1,475 Canadian neighbourhoods have a population and are in the sitemaps, the rest are noindex);
- Nothing of the grid is stored. One read of the database is in the render path: the local businesses of the place (`LocalNear`), kept 30 seconds per kind and place; when it fails the page is served without them, so a crawler never gets a 503 from it.
- One page a query: a page with real listings or businesses wins over a grid page for the same words (`twins.ts`, `server/one-page.ts`; the rule is in `docs/seo/keywords.md`). `/in/canada` pages point to the page with no place.
- Real data only: item text is plain description, place text is the place's own position, population and neighbours. A grid page makes up no price or availability: the businesses it shows carry their own prices, and price ranges are on the `/find` pages (0156). A place outside Toronto and the GTA says coming soon.
- Long-tail gate: indexable and in the sitemap = a base page, or a base page in Canada, a province or territory, or a Canadian city or neighbourhood that has a position and a population (`hasFacts`). Every other address is served at once with `noindex, follow` and linked from its neighbours.
- Sitemaps: `/sitemap-grid.xml` is an index of `/sitemaps/hubs.xml` and `/sitemaps/core-N.xml` (50,000 addresses each, place-major). Listed in robots.txt.
- IndexNow: once a day (daily job `indexnow-grid`) a window of 2,000 core addresses, moving with the date, goes to IndexNow; the older database queue still sends new and changed pages.
- Count: `addressable()` is arithmetic over the tables (bases x synonyms x use cases x places). On Dec 25 2026: 2,023,705,440 addresses (cap: 5 billion, REQ-028), 22,764 base pages, 365,642 in the sitemap core (the one-choice pages in every place with facts, no occasion hubs, which say the same in every town; since Dec 26, before that 5,416,576), 8 files, plus the 2,249 pages with no place (up to two choices, comparisons, occasion hubs). A page people found in search is listed whatever its number of choices (`src/server/earned.ts`). Longer combinations are served and linked, not listed.
- Text: templates over the tables, no AI call per page. Where model-written depth is wanted later, it runs on the server's own model through the queue, never in the render path.
- To add a dimension item: one line in `defs.ts`. Tests: `npm run test:unit`.

## Neighbourhood data cards (REQ-081, REQ-082)
Every grid page for a place shows the shared kit cards (`@almash/kit/place-data`, ids in `src/lib/seo-grid/blocks.ts`): people, age, homes, own or rent, income, languages, commute, weather, daylight, places around. Each card prints its source; a card with no real data for the place is left out. Daylight and places around are computed now; the census and climate cards appear when the server loads the datasets into the kit's `data/place-data` (ingestion runs where the network exists).
