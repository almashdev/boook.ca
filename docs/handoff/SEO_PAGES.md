# Boook SEO pages

Last checked against the code on Jan 2, 2027 (platform REQ-012, REQ-043, REQ-070, REQ-155). Boook is for cars, boats, jet skis, small stays and chauffeurs.
Every public page is offered to search: it says index, names itself as canonical and stands in a sitemap. There is no minimum of facts or listings (REQ-155).
A sentence comes from the dimension tables, the place set or the database. A missing fact leaves its sentence out. Keyword report: `docs/seo/keywords.md`. Grid rules: `docs/seo/grid.md`.

## 1. Page families

| Family | Address | Multipliers | Pages with no place | Code |
|---|---|---|---|---|
| Stays | `/stays/<type>/<bedrooms>/<length>/<amenity>` | 14 types, 6 sizes, 7 lengths, 20 amenities (pairs that exist) | 10,080 | `src/lib/seo-grid/defs.ts`, `engine.ts` |
| Boats and jet skis | `/boats/<type>/<group>/<trip>/<extra>` | 15 types, 5 group sizes, 6 trips, 11 extras | 3,774 | same |
| Cars | `/cars/<class>/<length>/<extra>` | 14 classes, 6 lengths, 10 extras | 840 | same |
| Car models | `/car-models/<model>/<length>/<extra>` | 48 models, 6 lengths, 10 extras | 2,880 | same |
| Chauffeur | `/chauffeur/<service>/<vehicle>/<time>/<extra>` | 8 services, 7 vehicles, 5 lengths, 6 extras | 1,680 | same |
| Owners | `/host/<asset>/<topic>` | 43 assets, 5 topics | 258 | same |
| Compare | `/compare/<group>/<a>-vs-<b>` | 6 groups | 1,422 | same |
| By occasion | `/for/<use case>` and `.../for/<use case>` on every family but owners | 6 occasions | 6 hubs, 124,056 pages | same |
| Place hubs | `/in/<place>` | Canada, its provinces and towns | 2,600 | `hubPage` in `engine.ts` |
| Area pairs | `/compare/areas/<place>/vs/<place>` | each place with its 8 nearest | up to 20,792 numbers | `areasPage` |

`.../in/<place>` multiplies every grid family by 2,599 places. Owner pages take Canadian places, regions and countries only.
Grid total: 377,013,001 numbers in the sitemap files (144,995 pages in each place). Counted with `gridParts` and `gridCount`.

| Family with real things | Address | Comes from |
|---|---|---|
| Local businesses | `/find`, `/find/<kind>[/<province>[/<town>]]` | 4 kinds: stays, boats, jet skis, chauffeurs; the database |
| One business | `/find/b/<slug>` | the database |
| Rentals by place | `/rentals`, `/rentals/<type>[/monthly]/<place>` | our own listings (`app.seo_page`) |
| One listing | `/book`, `/book/<slug>` | our own listings; samples are noindex and in no sitemap |
| Answers | `/answers`, `/answers/<slug>` | `src/server/answers.ts` |
| Guides | `/guides`, the licence guide, the Toronto rules guide, `/guide`, `/owners/guide`, `/partners/guide` | written pages with sources; step guides from the database |
| Notes | `/notes`, `/notes/<slug>` | written in Admin |

## 2. What is offered on every page

The list of the five things (`src/features/site/KindBar.tsx`, from `src/lib/offer.ts`) is on every public page: grid pages and hubs, rentals, local businesses, listings, answers, guides and the written pages.
`src/lib/offer-bar.test.ts` fails when a public page has no list. `/pick` is itself the list of kinds. The footer carries the five and every family hub.

## 3. Sections of a page, against the CarmaCars car page template

| CarmaCars block | Boook grid page | Boook listing or business page |
|---|---|---|
| Heading with the exact thing and the place | h1 from the choices and the place | h1 is the listing or business name |
| Photos of the thing | Partner cars of that type or model with photos (`src/features/site/CarsNow.tsx`); business cards with photos (`LocalNear`) | gallery; an example picture says it is an example |
| Description | each choice's own sentence and tips | the listing's or business's text |
| Specifications table | facts table of the choices | details grid |
| Rates | partner car day prices; starting price ranges of the place from 3 or more listings (`LocalNear`); asking prices on owner earnings and pricing pages (`HostAsks`) | price, cleaning fee, monthly price |
| Availability | none (a grid page is not one thing) | calendar and request form |
| Who can rent it, what is included | licence guide linked from boat pages | house rules, cancellation, deposit and ID |
| Pickup and place | place facts cards (people, homes, weather, daylight, places around), nearest places | location (never the exact address) |
| Reviews | waits for real reviews | real guest reviews only |
| FAQ | questions from the choices, with FAQPage | listing questions are on `/faq` and `/answers` |
| Similar and links | wider, narrower, other choices, nearby places, occasions | similar ones, place pages |
| Breadcrumb and JSON-LD | Breadcrumb, FAQPage, Organization, WebSite | Breadcrumb, Product or LocalBusiness |

## 4. Titles, sitemaps, links

- Title 20 to 60 characters, unique per page; description 70 to 160; one h1; canonical on its own address (`src/features/seo/meta.ts`, `titleOf` in `engine.ts` and `src/features/supply/words.ts`).
- `/sitemap.xml`: fixed pages, answers, real listings, place pages, businesses, notes. `/sitemap-grid.xml`: the grid, 50,000 addresses a file. IndexNow: the daily job.
- Every family hub is in the footer. A grid page links to the page with real things that answers the same words (`src/lib/seo-grid/twins.ts`).

## 5. Waiting

| What | Waits for |
|---|---|
| Review pages and ratings | real reviews |
| French | an owner decision |
| Search volumes and positions | Search Console sign-in (owner) |
| A price for a captain, an airport transfer fare, car age and deposit rules, boat or home insurance terms, earnings figures | facts Boook does not hold |
| Monthly place pages in more towns | listings that take monthly stays |
