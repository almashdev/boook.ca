# Boook keyword report and offer check (platform REQ-012)

Date: 2026-12-25. Search Console is not connected, so this report has no search volumes, clicks or positions. Volumes come once Search Console is connected.
"Who ranks now" lists pages a web search returned (the search tool is US based, so it is not a measured Canadian ranking).
State: has = a page of ours targets it. weak = a page exists but misses part of the query. missing = no page.
Scope asked: boats, jet skis, vehicles, chauffeurs and small stays only. The code and live site sell more (see Scope).

## Keywords by intent

| Keyword | Intent | Our page that should rank | State | Who ranks now |
|---|---|---|---|---|
| jet ski rental Toronto, per hour | local, price | `/boats/jet-ski/in/<place>`, `/find/jet-skis/on[/<town>]` | has (one page set; the town page shows its price range when 3 or more listings have a price) | [Getmyboat](https://www.getmyboat.com/boat-rental/jet-ski-rental/Toronto--Ontario--Canada/?page=1) |
| jet ski rental Ontario | head | `/find/jet-skis/on` | has | [Getmyboat](https://www.getmyboat.com/boat-rental/jet-ski-rental/Ontario--Canada/) |
| pontoon boat rental Lake Simcoe | local | `/boats/pontoon/in/<place>`, `/find/boats/on/<town>` | has (the grid page shows the businesses of the town) | [Getmyboat](https://www.getmyboat.com/boat-rental/pontoon-boat-rentals/Lake-Simcoe--Ontario--Canada/) |
| boat rental Toronto with captain | local | `/boats/.../with-captain/in/<place>` | weak (no rate) | [Harbourfront Centre](https://harbourfrontcentre.com/program/thnc/boat-rentals/), [Getmyboat](https://www.getmyboat.com/trips/VKVQgEGY) |
| do I need a licence to rent a boat or jet ski Ontario | question | `/guides/boat-and-jet-ski-licence-ontario` | has | [Transport Canada](https://tc.canada.ca/en/marine-transportation/marine-safety/boating-safety/rental-boats), [BoaterExam](https://www.boaterexam.com/blog/boating-license-for-a-jet-ski-in-ontario/) |
| car rental Toronto, rent a car GTA | head | `/cars-for-rent` | has | large rental firms and aggregators (not researched further) |
| exotic or luxury car rental Toronto price, age, deposit | price | `/cars-for-rent`, `/cars/<class>` | has prices when the partner has such a car; age and deposit rules not held | [Enterprise](https://www.enterprise.ca/en/help/faqs/requirements-for-renting-an-exotic-car.html), [Kayak](https://www.ca.kayak.com/Toronto-Luxury-car-Rentals.11592.clx.ksp) |
| chauffeur service Toronto | local | `/chauffeur`, `/find/chauffeurs/on` | has (`/chauffeur` for Canada, `/find/chauffeurs/on/<town>` for a town) | [Blacklane](https://www.blacklane.com/en/chauffeur-service-toronto), [Sixt](https://www.sixt.com/ride/chauffeur-limousine-service/toronto/) |
| airport transfer cost Toronto, hourly chauffeur rate | price | `/chauffeur/airport-transfer...` | has the range of listed prices when 3 or more show one; no fixed fare | [Blacklane](https://www.blacklane.com/en/countries/canada/toronto/chauffeur-service/), [Detailed Drivers](https://www.detaileddrivers.com/locations/toronto/chauffeur-service) |
| cottage rental near Toronto, pet friendly, hot tub | local | `/stays/cottage/.../in/<place>`, `/find/stays/on` | has | [Airbnb](https://www.airbnb.ca/greater-toronto-area-canada/stays/cottages), [Hipcamp](https://www.hipcamp.com/en-CA/d/canada/ontario/toronto/camping/cabins-and-pets) |
| monthly furnished rental Toronto | price | `/rentals/<type>/monthly/<place>`, `/stays/<type>/any-size/monthly/in/<place>` | weak: `/rentals` lists no place page yet | [Airbnb monthly](https://airbnb.com/toronto-canada/stays/monthly), [liv.rent](https://liv.rent/rental-listings/city/toronto/furnished-short-term-apartments), [Apartments.com](https://www.apartments.com/toronto-on/furnished/12/) |
| list my boat for rent, how much can I earn | supply | `/host/<asset>/<topic>`, `/post-a-listing` | weak (asking prices shown, no earnings figures) | [Boatsetter](https://www.boatsetter.com/why-list) |
| list my cottage, car, chauffeur service | supply | `/post-a-listing` | has | [Boatsetter](https://www.boatsetter.com/why-list) (boats) |
| short term rental rules Toronto principal residence | question | `/guides/toronto-short-term-rental-rules` | has | [City of Toronto](https://www.toronto.ca/community-people/housing-shelter/rental-housing-rights-information/short-term-rentals/short-term-rental-operators-hosts/) |
| Airbnb management Toronto fees | supply | none on purpose | out of scope (owner, Dec 24) | [Hostaway guide](https://www.hostaway.com/blog/airbnb-rules-in-toronto/) |
| boat or jet ski insurance when renting out | trust | `/host/<asset>/insurance` | weak | [BoatUS GEICO](https://boatus.geico.com/expert-advice/expert-advice-archive/2019/october/insurance-for-peer-to-peer-boat-rental) |

## Questions people ask, and where we answer

| Question | Where we answer |
|---|---|
| How do I book? | `/faq`, `/how-it-works` |
| Is there a damage deposit? Cancellation? | `/faq`, `/cancellation-policy` |
| Do I need a boating card, how old must I be? | `/guides/boat-and-jet-ski-licence-ontario` |
| What does an hour cost? | `/find/<kind>/<province>/<town>`: the range and the number of listings it comes from |
| Is a captain or driver included? | listing text; grid pages say ask |
| Car rental age and deposit? | booked on the partner site; not answered here |
| What can my boat or cottage earn? | `/owners#calculator` for a small stay; boats: not answered |

## Pages for the same words

Every page is offered to search (almash REQ-134, Dec 26 2026). Where two of our pages answer the same words, the one with real things on it is linked from the other:

1. **A kind in a town, a province or Canada** ("jet ski rentals in Barrie"): `/find/<kind>/<province>/<town>`, with the businesses and their price range.
2. **A kind of stay in a city** ("loft rentals in Toronto"): `/rentals/<type>/<place>`, with our own listings.
3. **Everything more exact** ("pontoon boat rentals in Barrie", "2-bedroom condo rentals"): the grid page.
4. **No place** ("condo rentals"): the grid page with no place. "In Canada" moves to it.

Every `/boats`, `/stays` and `/chauffeur` page shows the real businesses of its place, else the nearest ones, with a link to their `/find` page (`src/features/supply/LocalNear.tsx`). The `/find` pages link back to the kinds.

## Gaps closed on Dec 25 2026

1. Stay titles say "rental" and no title says "A Plain Guide" (`src/lib/seo-grid/defs.ts`, `engine.ts` titleOf). A long place name is cut before the choice, so no two pages of one place share a title.
2. Grid pages show businesses. 3. Pages for the same words (above).
4. and 6. Two guides with their sources and the day they were checked: `/guides/boat-and-jet-ski-licence-ontario` and `/guides/toronto-short-term-rental-rules`. Read the sources again before changing the day.
5. Price ranges on `/find` pages from 3 or more real prices, with the count (`db/migrations/0156_supply_prices.sql`).
7. The menu, the footer, the home page and one bar in the pages have the five things: cars, boats, jet skis, stays, chauffeurs (`src/lib/offer.ts`, `src/features/site/KindBar.tsx`).

## Scope and claims

- In scope: cars, boats, jet skis, small stays, chauffeurs. Tickets, clubs, events, villas, penthouses, mansions, homes of 5 bedrooms or more and management as a service are in no menu, sitemap or search page. Their addresses answer one permanent redirect (`src/lib/seo-grid/retired.ts`, REQ-030). Listings of those kinds stay in the database with their pages; they are only not promoted (`promoted()` in `src/lib/offer.ts`).
- Removed for want of proof: years of experience, "GTA + USA markets", "Hand-picked", "verified", "Turo-style", "5-star", "24/7", "within 2 hours", "onboard within 2 weeks".

## Gaps closed on Jan 2 2027

1. The list of the five things is on every public page, also local businesses, listings, answers, guides and the written pages (`src/features/site/KindBar.tsx`, `ContentPage.tsx`, `FindShell`; test `src/lib/offer-bar.test.ts`).
2. Car class and car model pages show the partner's cars of that type or model with their day price (`src/features/site/CarsNow.tsx`, `src/lib/grid-facts.ts`).
3. Grid pages of a place show the starting price range of the place from 3 or more listings, so chauffeur, boat and stay pages carry real prices (`src/features/supply/LocalNear.tsx`).
4. Owner earnings and pricing pages show what listings ask (`src/features/supply/HostAsks.tsx`). These are asking prices, not earnings.
5. The booking pages no longer say tickets. `/services` and `/notes` are in the sitemap.

## Still open

- Boat with captain: no captain rate is stored. Airport transfer: no fixed fare is stored, only each business's starting price.
- Partner car age and deposit rules, insurance terms and earnings figures: Boook does not hold them.
- Monthly place pages open as listings that take monthly stays are added. Review pages wait for real reviews. French waits for an owner decision.
- Search volumes and positions wait for the Search Console sign-in (owner).

## Not checked

- One live town page (`/boats/jet-ski/in/toronto`, a guessed address) did not load in the check tool; not confirmed either way.
- The live sitemaps were too long to read in full, so no URL counts are given.
