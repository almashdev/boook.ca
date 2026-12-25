# Boook keyword report and offer check (platform REQ-012)

Date: 2026-12-25. Search Console is not connected, so this report has no search volumes, clicks or positions. Volumes come once Search Console is connected.
"Who ranks now" lists pages a web search returned (the search tool is US based, so it is not a measured Canadian ranking).
State: has = a page of ours targets it. weak = a page exists but misses part of the query. missing = no page.
Scope asked: boats, jet skis, vehicles, chauffeurs and small stays only. The code and live site sell more (see Scope).

## Keywords by intent

| Keyword | Intent | Our page that should rank | State | Who ranks now |
|---|---|---|---|---|
| jet ski rental Toronto, per hour | local, price | `/boats/jet-ski/in/<place>`, `/find/jet-skis/on[/<town>]` | weak (two page sets, the grid one has no business or price) | [Getmyboat](https://www.getmyboat.com/boat-rental/jet-ski-rental/Toronto--Ontario--Canada/?page=1) |
| jet ski rental Ontario | head | `/find/jet-skis/on` | has | [Getmyboat](https://www.getmyboat.com/boat-rental/jet-ski-rental/Ontario--Canada/) |
| pontoon boat rental Lake Simcoe | local | `/boats/pontoon/in/<place>`, `/find/boats/on/<town>` | weak | [Getmyboat](https://www.getmyboat.com/boat-rental/pontoon-boat-rentals/Lake-Simcoe--Ontario--Canada/) |
| boat rental Toronto with captain | local | `/boats/.../with-captain/in/<place>` | weak (no rate) | [Harbourfront Centre](https://harbourfrontcentre.com/program/thnc/boat-rentals/), [Getmyboat](https://www.getmyboat.com/trips/VKVQgEGY) |
| do I need a licence to rent a boat or jet ski Ontario | question | new guide | missing | [Transport Canada](https://tc.canada.ca/en/marine-transportation/marine-safety/boating-safety/rental-boats), [BoaterExam](https://www.boaterexam.com/blog/boating-license-for-a-jet-ski-in-ontario/) |
| car rental Toronto, rent a car GTA | head | `/cars-for-rent` | has | large rental firms and aggregators (not researched further) |
| exotic or luxury car rental Toronto price, age, deposit | price | `/cars-for-rent`, `/cars/<class>` | weak (no class page with real prices and rules) | [Enterprise](https://www.enterprise.ca/en/help/faqs/requirements-for-renting-an-exotic-car.html), [Kayak](https://www.ca.kayak.com/Toronto-Luxury-car-Rentals.11592.clx.ksp) |
| chauffeur service Toronto | local | `/chauffeur`, `/find/chauffeurs/on` | has (two pages compete) | [Blacklane](https://www.blacklane.com/en/chauffeur-service-toronto), [Sixt](https://www.sixt.com/ride/chauffeur-limousine-service/toronto/) |
| airport transfer cost Toronto, hourly chauffeur rate | price | `/chauffeur/airport-transfer...` | weak (no price on the page) | [Blacklane](https://www.blacklane.com/en/countries/canada/toronto/chauffeur-service/), [Detailed Drivers](https://www.detaileddrivers.com/locations/toronto/chauffeur-service) |
| cottage rental near Toronto, pet friendly, hot tub | local | `/stays/cottage/.../in/<place>`, `/find/stays/on` | weak (title has no "rental") | [Airbnb](https://www.airbnb.ca/greater-toronto-area-canada/stays/cottages), [Hipcamp](https://www.hipcamp.com/en-CA/d/canada/ontario/toronto/camping/cabins-and-pets) |
| monthly furnished rental Toronto | price | `/rentals/<type>/monthly/<place>`, `/stays/<type>/any-size/monthly/in/<place>` | weak: `/rentals` lists no place page yet | [Airbnb monthly](https://airbnb.com/toronto-canada/stays/monthly), [liv.rent](https://liv.rent/rental-listings/city/toronto/furnished-short-term-apartments), [Apartments.com](https://www.apartments.com/toronto-on/furnished/12/) |
| list my boat for rent, how much can I earn | supply | `/host/<asset>/<topic>`, `/post-a-listing` | weak (no figures) | [Boatsetter](https://www.boatsetter.com/why-list) |
| list my cottage, car, chauffeur service | supply | `/post-a-listing` | has | [Boatsetter](https://www.boatsetter.com/why-list) (boats) |
| short term rental rules Toronto principal residence | question | new guide, linked from `/list-your-property` | missing (no guide found) | [City of Toronto](https://www.toronto.ca/community-people/housing-shelter/rental-housing-rights-information/short-term-rentals/short-term-rental-operators-hosts/) |
| Airbnb management Toronto fees | supply | `/list-your-property`, `/owners` | has (outside the asked scope) | [Hostaway guide](https://www.hostaway.com/blog/airbnb-rules-in-toronto/) |
| boat or jet ski insurance when renting out | trust | `/host/<asset>/insurance` | weak | [BoatUS GEICO](https://boatus.geico.com/expert-advice/expert-advice-archive/2019/october/insurance-for-peer-to-peer-boat-rental) |

## Questions people ask, and where we answer

| Question | Where we answer |
|---|---|
| How do I book? | `/faq`, `/how-it-works` |
| Is there a damage deposit? Cancellation? | `/faq`, `/cancellation-policy` |
| Do I need a boating card, how old must I be? | grid pages only say "ask about the licence"; no answer |
| What does an hour cost? | some listings on `/book` and `/find/b/<business>`; no category or town page gives a range |
| Is a captain or driver included? | listing text; grid pages say ask |
| Car rental age and deposit? | booked on the partner site; not answered here |
| What can my boat or cottage earn? | the home calculator covers homes only |

## Ranked gaps and where the fix goes

1. Stay grid pages never say "rental". Live `/stays/cottage` is titled "Cottages: A Plain Guide". The phrase is the item word only (`src/lib/seo-grid/defs.ts:76`) and the fallback adds "A Plain Guide" (`src/lib/seo-grid/engine.ts:43`). Boat pages read "Jet ski rentals: A Plain Guide" on live. Use "Cottage rentals" and a title that says rent.
2. Grid pages show no businesses. Live `/boats/jet-ski` has none and no body link to `/find/jet-skis`, while `/find/jet-skis/on` lists 20. `LocalNear` is on the hubs only; add it (or a link) in `src/features/seo/GridPage.tsx:47`.
3. Two page sets compete for the same query (`/boats/jet-ski/...` against `/find/jet-skis/...`, `/chauffeur` against `/find/chauffeurs`, `/stays/...` against `/find/stays`). Pick `/find` as the town page and link the grid to it: `src/lib/seo-grid/engine.ts:115`.
4. No licence and age answer for boats and jet skis. Add a guide citing Transport Canada and link it from the boat family.
5. No price ranges by kind and town, although listings carry prices. Add the range from real listings only, on `src/app/(site)/find/[...slug]/page.tsx:37`.
6. No page on Toronto short term rental rules (cite the City page).
7. Small stays have no menu entry of their own: "Stays" opens a grid of 17 property types including villas and mansions (`src/features/site/menu.ts:6`, `src/lib/seo-grid/defs.ts:74`). The small motels and inns are under "Local businesses".

## Scope and unsupported claims

Scope conflict: the ask says boats, jet skis, vehicles, chauffeurs and small stays only. Still live or in code:
- Tickets: menu `src/features/site/menu.ts:7`, a whole grid family `src/lib/seo-grid/defs.ts:178`.
- Property management, vehicle management, concierge: `src/features/site/home/services-section.tsx:9-19`, `/owners`, `/list-your-property`.
- Clubs and events: `src/app/(site)/page.tsx:12`, `src/features/site/faq.ts:10`.
- Large stay types (mansion, villa, penthouse): `src/lib/seo-grid/defs.ts:74`.
Removing pages needs an owner decision and one redirect each (REQ-030). This report changes none.

Claims on the live home page with no source (the knowledge base says real, sourced content only):
- "7+ Years Property Rental, 9+ Years Maintenance, 5+ Years Vehicle Rental": `src/features/site/home/social-proof.tsx:1`.
- "GTA + USA Markets" and "US markets", while `llms.txt` code names Toronto and the GTA: `social-proof.tsx:1`, `src/features/site/footer.tsx:60`, `src/features/site/Calculator.tsx:143`.
- "Hand-picked homes and suites, verified": `src/features/site/home/guest-experience.tsx:11`.
- "Turo-style operations" (a competitor's name): `src/features/site/home/services-section.tsx:15`.

## Offer check

Offers, from code and live pages: small stays (own listings, local businesses, 17 types on the grid), boats, jet skis, cars (partner car fleet and car model pages), chauffeurs, tickets, posting a listing, property and vehicle management, referral partners.

Every `(site)` page carries the header menu (`src/features/site/menu.ts:5-7`: stays, boats, cars, chauffeur, tickets, local businesses) and the footer (`src/features/site/footer.tsx:24-40`: stays, boats and jet skis, cars, car models, chauffeur, tickets). Checked live on `/stays/cottage`. So every SEO page family passes on "menu or links count". Jet skis have no entry of their own: they sit under Boats.

| Page family | In the page body | Passes with menu and footer |
|---|---|---|
| `/` | management, vehicle management, concierge; no boats, jet skis, chauffeur or stays list | yes |
| `/stays`, `/boats`, `/cars`, `/car-models`, `/chauffeur`, `/tickets`, `/host`, `/manage`, `/compare`, `/for` and deeper | own family only (`engine.ts:104-116`) | yes |
| `/in/<place>` | every family | yes |
| `/find/...` | stays, boats, jet skis, chauffeurs tabs; no cars | yes |
| `/book/<slug>` | cars, boats, tickets, chauffeur block | yes |
| `/rentals/<type>/<place>` | rentals only | yes |

If the owner's rule means a list bar in the body of every SEO page, the grid, home and rentals rows fail it. One shared bar in `src/features/seo/GridPage.tsx` and the home page would close most of it.

## Not checked

- One live town page (`/boats/jet-ski/in/toronto`, a guessed address) did not load in the check tool; not confirmed either way.
- The live sitemaps were too long to read in full, so no URL counts are given.
