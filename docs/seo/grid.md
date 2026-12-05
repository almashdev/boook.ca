---
name: SEO grid
description: How the BOOOK SEO grid is built, counted, gated and sent to search engines (REQ-024)
---
# SEO grid (REQ-024, platform REQ-071)

Code: `src/lib/seo-grid` (`engine.ts` is the same file in every Almash brand, `defs.ts` holds this brand's dimensions, `places.ts` reads the shared world place set).

- Address grammar: `/stays/<type>/<bedrooms>/<stay length>/<amenity>[/for/<use case>][/in/<place>]` (any prefix of the four), `/manage/<service>/<type>`, `/compare/<group>/<a>-vs-<b>`, `/compare/areas/<place>/vs/<place>`, `/for/<use case>[/in/<place>]`, `/in/<place>`. An item may be written as one of its synonyms (noindex, canonical on the plain name).
- Places: `@almash/kit/world-places` (GeoNames CC BY 4.0, OpenStreetMap ODbL for Canadian neighbourhoods), data files in `packages/kit/data/world-places`, read at run time (traced into the standalone build by `next.config.ts`). 265,613 places today (kit 0.4.8; 1,475 Canadian neighbourhoods have a population and are in the sitemaps, the rest are noindex);
- Nothing is stored and no database is read in the render path, so a crawler never gets a 503 from a slow query.
- Real data only: item text is plain description, place text is the place's own position, population and neighbours. Prices, availability and listing counts are never written on a grid page: they live on the listings and the older database-backed `/rentals` pages. A place outside Toronto and the GTA says coming soon.
- Long-tail gate: indexable and in the sitemap = a base page, or a base page in Canada, a province or territory, or a Canadian city or neighbourhood that has a position and a population (`hasFacts`). Every other address is served at once with `noindex, follow` and linked from its neighbours.
- Sitemaps: `/sitemap-grid.xml` is an index of `/sitemaps/hubs.xml` and `/sitemaps/core-N.xml` (50,000 addresses each, place-major). Listed in robots.txt.
- IndexNow: once a day (daily job `indexnow-grid`) a window of 2,000 core addresses, moving with the date, goes to IndexNow; the older database queue still sends new and changed pages.
- Count: `addressable()` is arithmetic over the tables (bases x synonyms x use cases x places). Today: 30,312,400,899 addresses, 1,821 base pages, 6,570,168 in the sitemap core, 132 files.
- Text: templates over the tables, no AI call per page. Where model-written depth is wanted later, it runs on the server's own model through the queue, never in the render path.
- To add a dimension item: one line in `defs.ts`. Tests: `npm run test:unit`.
