# The list of places is held once (almash REQ-074)

The site used 1.375 of its 1.5 GB. Pages and routes are two bundles, and each kept its own copy of the place index and of the 170,000 world places behind the redirects of retired places.

- `@almash/kit` 0.117.1: only the answers of `retiredPlaces` are kept, not the rows.
- `src/lib/seo-grid/places.ts` and `retired.ts` hold their result on `globalThis`, once for the whole process.
- `src/lib/seo-grid/once.test.ts` loads both files twice and fails when a second copy is made.

Adverts from broken-into websites (Ajar 0254): all 16,325 listings of the public feed were read with the same words on Jan 1 2027: none found. Boook keeps no free text from those websites (names come from the map and the registry; facts and offers are fixed fields), and a person reviews every posted listing, so no rule was added here.
