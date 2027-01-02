---
name: SEO grid
description: How the BOOOK SEO grid is built, counted, gated and sent to search engines (REQ-024)
---
# SEO grid (REQ-024, platform REQ-071)

Code: `src/lib/seo-grid` (`engine.ts` is the same file in every Almash brand, `defs.ts` holds this brand's dimensions, `places.ts` reads the shared world place set).

- Families (REQ-025): `/stays` (14 types x 6 sizes x 7 lengths x 20 amenities), `/boats` (15 boat and jet ski types x 5 group sizes x 6 trips x 11 extras), `/cars` (14 x 6 x 10), `/car-models` (48 makes and models x 6 x 10), `/chauffeur` (8 x 7 x 5 x 6), `/host` (supply side, REQ-027: 43 asset types x 5 topics, no occasions, linked openly to the guest side); 6 occasions (use cases) multiply every family but `/host`. Pairs that do not exist (a tiny home with 4 bedrooms, a canoe for 26) have no page and redirect to the wider one. Tickets, management and large homes were removed on Dec 25 2026: `retired.ts` sends each address to the nearest page in one step.
- Address grammar: `/stays/<type>/<bedrooms>/<stay length>/<amenity>[/for/<use case>][/in/<place>]` (any prefix of the four), `/compare/<group>/<a>-vs-<b>`, `/compare/areas/<place>/vs/<place>`, `/for/<use case>[/in/<place>]`, `/in/<place>`. Another way of writing a page (a synonym, a last choice that chooses nothing, "in Canada", two places the other way round) answers one permanent redirect to it.
- Places: `@almash/kit/world-places` (GeoNames CC BY 4.0, OpenStreetMap ODbL for Canadian neighbourhoods), read at run time (traced into the standalone build by `next.config.ts`): Canada, its provinces and the 2,600 places with the most people. A town the source lists twice is one place; the address of the smaller entry moves to it. Two places with one name each say the city they are near.
- Nothing of the grid is stored. Reads in the render path are held reads, kept 30 seconds per kind and place: the local businesses of the place and their price range (`LocalNear`), the partner's cars on car pages (`CarsNow`) and asking prices on owner pages (`HostAsks`); when it fails the page is served without them, so a crawler never gets a 503 from it.
- A grid page whose words are also answered by a page with our own places links to it (`twins.ts`, `server/one-page.ts`); both are offered.
- Real data only: item text is plain description, place text is the place's own position, population and neighbours. A grid page makes up no price or availability: the businesses and partner cars it shows carry their own prices, and a price range is shown only from 3 or more listed prices (0156). A place outside Toronto and the GTA says coming soon.
- Every page is offered (almash REQ-134, Dec 26 2026): it says index, names itself as canonical and stands in one sitemap file. There is no minimum of facts, people or businesses. A page added to the tables joins by itself.
- Titles: each page of a place has its own, at most 60 characters. `titleOf` says the choice shorter and shorter (`Family.short`) before it cuts the place.
- Sitemaps: `/sitemap-grid.xml` is an index of `/sitemaps/<kind>-N.xml`, 50,000 addresses each, the strongest first (`gridParts`, kit `page-files`): `base` (no place), `places`, `core` (up to two choices), `deep`, `for` and `fordeep` (with an occasion), `areas`. A file is worked out from its number. At most two are made at once (503 with Retry-After for the next).
- Check: `npx almash-sitemap-check <origin>` draws random pages from every kind of file; each must answer 200, say index and name itself. The smoke run does it.
- IndexNow: once a day (daily job `indexnow-grid`) a window of 2,000 core addresses, moving with the date, goes to IndexNow; the older database queue still sends new and changed pages.
- Count (Dec 26 2026): 377,013,001 numbers in 7,544 files (cap: 5 billion, REQ-028): 145,005 pages without a place, and 144,995 in each of 2,599 places.
- Text: templates over the tables, no AI call per page. Where model-written depth is wanted later, it runs on the server's own model through the queue, never in the render path.
- To add a dimension item: one line in `defs.ts`. Tests: `npm run test:unit`.

## Neighbourhood data cards (REQ-081, REQ-082)
Every grid page for a place shows the shared kit cards (`@almash/kit/place-data`, ids in `src/lib/seo-grid/blocks.ts`): people, age, homes, own or rent, income, languages, commute, weather, daylight, places around. Each card prints its source; a card with no real data for the place is left out. Daylight and places around are computed now; the census and climate cards appear when the server loads the datasets into the kit's `data/place-data` (ingestion runs where the network exists).
