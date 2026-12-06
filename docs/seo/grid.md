---
name: SEO grid
description: How the BOOOK SEO grid is built, counted, gated and sent to search engines (REQ-024)
---
# SEO grid (REQ-024, platform REQ-071)

Code: `src/lib/seo-grid` (`engine.ts` is the same file in every Almash brand, `defs.ts` holds this brand's dimensions, `places.ts` reads the shared world place set).

- Families (REQ-025): `/stays` (17 types x 9 sizes x 7 lengths x 20 amenities), `/boats` (15 boat and jet ski types x 5 group sizes x 6 trips x 11 extras), `/cars` (14 x 6 x 10), `/car-models` (48 makes and models x 6 x 10), `/chauffeur` (8 x 7 x 5 x 6), `/tickets` (12 x 6 x 6), `/host` (supply side, REQ-027: 58 asset types x 6 topics x 12,022 places in Canada plus every state, province and country, no occasions, linked openly to the guest side), `/manage`; 6 occasions (use cases) multiply every family.
- Address grammar: `/stays/<type>/<bedrooms>/<stay length>/<amenity>[/for/<use case>][/in/<place>]` (any prefix of the four), `/manage/<service>/<type>`, `/compare/<group>/<a>-vs-<b>`, `/compare/areas/<place>/vs/<place>`, `/for/<use case>[/in/<place>]`, `/in/<place>`. An item may be written as one of its synonyms (noindex, canonical on the plain name).
- Places: `@almash/kit/world-places` (GeoNames CC BY 4.0, OpenStreetMap ODbL for Canadian neighbourhoods), data files in `packages/kit/data/world-places`, read at run time (traced into the standalone build by `next.config.ts`). 265,613 places today (kit 0.4.8; 1,475 Canadian neighbourhoods have a population and are in the sitemaps, the rest are noindex);
- Nothing is stored and no database is read in the render path, so a crawler never gets a 503 from a slow query.
- Real data only: item text is plain description, place text is the place's own position, population and neighbours. Prices, availability and listing counts are never written on a grid page: they live on the listings and the older database-backed `/rentals` pages. A place outside Toronto and the GTA says coming soon.
- Long-tail gate: indexable and in the sitemap = a base page, or a base page in Canada, a province or territory, or a Canadian city or neighbourhood that has a position and a population (`hasFacts`). Every other address is served at once with `noindex, follow` and linked from its neighbours.
- Sitemaps: `/sitemap-grid.xml` is an index of `/sitemaps/hubs.xml` and `/sitemaps/core-N.xml` (50,000 addresses each, place-major). Listed in robots.txt.
- IndexNow: once a day (daily job `indexnow-grid`) a window of 2,000 core addresses, moving with the date, goes to IndexNow; the older database queue still sends new and changed pages.
- Count: `addressable()` is arithmetic over the tables (bases x synonyms x use cases x places). Today (REQ-025, owner-approved multipliers): about 380 billion addresses, 36,474 base pages, 8,915,368 in the sitemap core (family pages with up to two choices, comparisons and occasion hubs, in every place with facts), 179 files. Longer combinations are served and linked, not listed.
- Text: templates over the tables, no AI call per page. Where model-written depth is wanted later, it runs on the server's own model through the queue, never in the render path.
- To add a dimension item: one line in `defs.ts`. Tests: `npm run test:unit`.

## Neighbourhood data cards (REQ-081, REQ-082)
Every grid page for a place shows the shared kit cards (`@almash/kit/place-data`, ids in `src/lib/seo-grid/blocks.ts`): people, age, homes, own or rent, income, languages, commute, weather, daylight, places around. Each card prints its source; a card with no real data for the place is left out. Daylight and places around are computed now; the census and climate cards appear when the server loads the datasets into the kit's `data/place-data` (ingestion runs where the network exists).
