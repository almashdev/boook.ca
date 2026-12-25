# Old features: kept or dropped (REQ-053)

Source: `docs/handoff/EXISTING.md`, the earlier build read file by file (`main` at `3fd5af02` and the side branches). Every page, route, form and integration it lists is below. Kept rows name the file that holds the feature today; Dropped rows give the reason from BUILD_PLAN.md or EXISTING.md "Keep, upgrade, replace". `npm run check:old-features` fails when a Kept path does not exist.

## Pages and routes

| Old item | Kind | Status | Current path (Kept) or reason (Dropped) |
|---|---|---|---|
| Home `/`: hero word reel and BOOOK reveal | page | Kept | `src/app/(site)/page.tsx`, `src/features/site/HeroSection.tsx` |
| Home: services (property, vehicle, concierge) | page part | Dropped | Owner, Dec 24 2026: Boook does cars, boats, jet skis, small stays and chauffeurs only |
| Home: guest experience (4 facts) | page part | Kept | `src/features/site/home/guest-experience.tsx` |
| Home: social proof marquee | page part | Dropped | Claims with no proof (years of experience, US markets); requirements, Dec 24 2026 |
| Income calculator, now on `/owners#calculator` (property only) | page part | Kept | `src/features/site/Calculator.tsx` |
| Home: how it works (You list, We manage, You earn) | page part | Dropped | It sold management; `/list-your-property` has the owner's steps |
| Home: CTA banner (For Owners, Browse and Book) | page part | Kept | `src/features/site/home/cta-banner.tsx` |
| Home: testimonials (3 quotes) | page part | Dropped | Invented reviews with no source (EXISTING.md quality note 4); removed until real reviews exist |
| `/book` marketplace with five categories and filters | page | Kept | `src/app/(site)/book/page.tsx`, `src/features/site/Marketplace.tsx` |
| One page per listing | page | Kept | `src/app/(site)/book/[slug]/page.tsx` |
| `/owners`, now for owners of small stays (vehicle, investor and concierge sections removed Dec 25 2026) | page | Kept | `src/app/(site)/owners/page.tsx`, `src/features/site/pages/OwnersPage.tsx` |
| `/contact` with contact details and form | page | Kept | `src/app/(site)/contact/page.tsx`, `src/features/site/pages/ContactPage.tsx` |
| `/terms` | page | Kept | `src/app/(site)/terms/page.tsx` |
| `/privacy` | page | Kept | `src/app/(site)/privacy/page.tsx` |
| `/admin` listings and inquiries tabs behind a browser password | portal | Kept | `src/app/admin/listings/page.tsx`, `src/app/staff/leads/page.tsx` |
| `GET /api/listings` (used by no page) | route | Dropped | Unused; EXISTING.md "Keep, upgrade, replace": remove the unused API route |
| `POST /api/inquiries` (JSON file writes, leads lost) | route | Kept | `src/app/api/capture/route.ts` |
| Admin inquiries and listings JSON API with `x-admin-key` | route | Dropped | Public admin key (EXISTING.md quality note 1); replaced by the Admin portal behind hub sign-in |
| Generated favicon `/icon` (gold O on black) | route | Kept | `src/app/icon.tsx` |
| Redirects `/for-owners`, `/for-vehicles`, `/for-investors`, `/concierge`, `/calculator` | redirects | Kept | `next.config.ts` |
| Redirect `/about` to `/contact` | redirect | Dropped | `/about` is now a page of its own (About, `src/app/(site)/about/page.tsx`), so the old redirect would hide it |
| Floating WhatsApp button | page part | Kept | `src/features/site/whatsapp-button.tsx` |
| Older hero `hero-animation.tsx`, shadcn starter, `hooks/*`, `styles/globals.css`, placeholder images | files | Dropped | Unused by any page; EXISTING.md "Keep, upgrade, replace" |

## Forms

| Old item | Kind | Status | Current path (Kept) or reason (Dropped) |
|---|---|---|---|
| Stay inquiry modal (dates, guests, estimate, contact) | form | Kept | `src/features/site/Marketplace.tsx`, `src/app/api/capture/route.ts` |
| Concierge partner form | form | Kept | `src/features/site/pages/OwnersPage.tsx` |
| Contact form (I am a: owner, investor, guest and the rest) | form | Kept | `src/features/site/pages/ContactPage.tsx` |

## Data, content and integrations

| Old item | Kind | Status | Current path (Kept) or reason (Dropped) |
|---|---|---|---|
| 56 sample listings (flagged as samples, out of search) | data | Kept | `db/migrations/0015_sample_listings.sql` |
| Inquiry statuses new, contacted, confirmed, declined | data | Kept | `db/migrations/0010_capture.sql` |
| Management fee tiers | data | Kept | `db/migrations/0006_settings.sql` |
| Income calculator numbers | data | Kept | `db/migrations/0006_settings.sql`, `src/features/site/Calculator.tsx` |
| TripleO divider and wordmark with the gold O | brand | Kept | `src/features/site/TripleO.tsx` |
| Brand colours and square corners | brand | Kept | `src/app/globals.css` |
| Navbar and footer copy | content | Kept | `src/features/site/navbar.tsx`, `src/features/site/footer.tsx` |
| GSAP and framer-motion animations, `lucide-react` icons | library | Kept | `package.json` |
| Vercel Analytics and Speed Insights | integration | Dropped | Hosting rule: first-party beacon only, no `@vercel/*` packages |
| Hot-linked Unsplash photos shown as bookable | content | Dropped | Samples are flagged and kept out of search (EXISTING.md quality note 6) |
| `typescript.ignoreBuildErrors`, `images.unoptimized` | config | Dropped | Type errors turned on (EXISTING.md quality note 8) |
| Env names `ADMIN_SECRET`, `NEXT_PUBLIC_ADMIN_PASSWORD`, `NEXT_PUBLIC_ADMIN_KEY` | config | Dropped | Public admin secret (EXISTING.md quality note 1); staff sign in through the hub |

## Side branches

| Old item | Kind | Status | Current path (Kept) or reason (Dropped) |
|---|---|---|---|
| `claude/review-boook-project-SmWPu` and `v0/info-b03afaa7` | branches | Dropped | Already in `main` at the snapshot; nothing of their own to port |
| `boook-site-changes`: split CTA banner | page part | Kept | `src/features/site/home/cta-banner.tsx` |
| `boook-site-changes`: marquee, how it works, services cards | page parts | Dropped | Unproven claims and management selling; requirements, Dec 24 2026 |
| `boook-site-changes`: WhatsApp button with tooltip, footer anchor links | page parts | Kept | `src/features/site/whatsapp-button.tsx`, `src/features/site/footer.tsx` |
| `boook-site-changes`: older word reel hero | page part | Dropped | Superseded by the current hero with the same reel |
| `boook-site-changes`: new named testimonials | page part | Dropped | Invented reviews (EXISTING.md quality note 4) |
