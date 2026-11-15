# Boook: what the existing repo already does

Snapshot read file by file: `almashdev/boook.ca` at commit `3fd5af02`. Nothing here is thrown away without a reason; BUILD_PLAN.md marks every row "Exists, keep", "Exists, upgrade (...)", "Copy from CarmaCars" or "New" against this file.

**Scope found in the code is wider than "property rentals".** The live site sells three things: (1) short-term rental management for property owners (Airbnb style), (2) vehicle rental management for car owners (Turo style), (3) a guest "book an experience" marketplace across five categories: properties, vehicles, boats, clubs and lounges, events and tickets, plus a concierge partner programme for other hosts (revenue share). Investors are pitched turnkey STR setup. The build plan below keeps all of it (added rows "Boook site features").

## Stack and versions

- Next.js 16.1.6 (App Router), React 19.2.4, TypeScript 5.7.3, Tailwind CSS 4.2, `tw-animate-css`, `shadcn/tailwind.css`. Built and synced by v0. pnpm (`pnpm-lock.yaml`). Package name `my-project`.
- Libraries actually used: `gsap` 3.14 with ScrollTrigger (hero), `framer-motion` 11 (reveals, menus, legal pages), `lucide-react`, `next/og` (generated favicon), `@vercel/analytics` 1.6.1, `@vercel/speed-insights` 2. The rest (`@gsap/react`, the Radix/shadcn starter, recharts, cmdk, embla, vaul, react-hook-form, zod, sonner, react-day-picker, input-otp, next-themes) is unused.
- No web font loaded (system sans). Radius 0 (square corners) is part of the look.
- `next.config.mjs`: `typescript.ignoreBuildErrors: true`, `images.unoptimized: true`, six redirects (below).
- Hosting: Vercel. Storage: JSON files in the repo (`data/listings.json`, `data/inquiries.json`) written by API routes.

## Pages and routes

| Route | What it does |
|---|---|
| `/` | Hero (GSAP pinned scroll: "book with an extra" + word reel night, stay, guest, day, km, smile, O, then merges into the BOOOK wordmark with the gold third O; auto-plays on mobile), services (property management, vehicle management, concierge), guest experience (4 perks), social proof marquee (7+ years property rental, 9+ years maintenance, 5+ years vehicle rental, GTA + USA), income calculator (`#calculator`), how it works (You list, We manage, You earn), testimonials (3), CTA banner (For Owners / Browse & Book). |
| `/book` | Client page: listings from `data/listings.json` (bundled at build) with date range, category, city, guests filters and category tabs; listing cards (image, category, location, description, price per unit, Available or Inquire); "Check Availability" opens an inquiry modal (editable dates and guests, estimated total = price x nights x guests, name*, email*, phone, message) that posts to `/api/inquiries`; WhatsApp fallback on error or no results. |
| `/owners` | Sticky sub-nav; Property owners (8 services, management fee tier table), Vehicle owners (5 services, own account or Boook managed fleet), Investors (5 steps: market analysis, acquisition guidance, setup and furnishing, listing launch, Boook manages; "onboard within 2 weeks"), Concierge partnership (6 experience tags, partner form posting to `/api/inquiries`). |
| `/contact` | About (stat row, 4 values), contact details (info@ desk address, WhatsApp, "respond within 2 hours"), contact form (full name*, email*, phone, I am a: property owner / vehicle owner / investor / guest / traveler, city or market, message) posting to `/api/inquiries`. |
| `/terms`, `/privacy` | Static legal text, "Last updated: January 2025", Ontario law; contact address hello@ (differs from info@ used elsewhere). |
| `/admin` | Client page behind a password compared in the browser; tabs Listings (table, add/edit drawer, availability toggle, delete with confirm) and Inquiries (table, status new / contacted / confirmed / declined). Calls the admin API with an `x-admin-key` header. |
| `GET /api/listings` | Listings filtered by category, city, guests (unused by the pages, which import the JSON directly). |
| `POST /api/inquiries` | Appends an inquiry to `data/inquiries.json` (id = timestamp, status new). |
| `GET /api/admin/inquiries`, `PATCH /api/admin/inquiries/[id]` | Admin list and status change (merges any body fields). |
| `GET/POST /api/admin/listings`, `PATCH/DELETE /api/admin/listings/[id]` | Admin listing CRUD on the JSON file (merges any body fields). |
| `/icon` (`app/icon.tsx`) | Generated 32 px favicon: gold "O" on black. |
| Redirects | `/for-owners`, `/for-vehicles`, `/for-investors` to `/owners` (301); `/concierge` to `/book` (301); `/about` to `/contact` (301); `/calculator` to `/#calculator` (302). |

Floating WhatsApp button on every page (appears after 3 s). Unused: `components/home/hero-animation.tsx` (older hero, links to the redirected URLs), `GET /api/listings`, shadcn starter, `hooks/*`, `styles/globals.css`, `public/placeholder*`.

## Forms and where submissions go

All three forms (stay inquiry, concierge partner, contact) post to `POST /api/inquiries`, which writes `data/inquiries.json`. On Vercel the file system is read-only or reset on every deploy, so **inquiries are lost** (the committed file is `[]`); the admin Inquiries tab shows nothing durable. No email is sent to anyone, no bot check, no rate limit, no consent.

## Data, backends and env var names

- `data/listings.json`: 56 sample listings (property 12, club 12, event 14, vehicle 11, boat 7; Toronto 47, GTA 8, USA 1; price units night, day, evening, person, half-day, hour). Fields: id, category, title, location, city, description, price, priceUnit, maxGuests, images (all Unsplash stock photos), available, featured. These are sample items, not real inventory.
- Env var names: `ADMIN_SECRET` (server), `NEXT_PUBLIC_ADMIN_PASSWORD`, `NEXT_PUBLIC_ADMIN_KEY` (`.env.local.example`).

## Integrations

Vercel Analytics and Speed Insights, Unsplash image URLs, `wa.me` links (6 places), `mailto:`, Instagram and Twitter handles in metadata.

## Content worth keeping

- **Management fee tiers** (properties and vehicles): 1 = 35%, 2 to 3 = 28%, 4 to 6 = 22%, 7 to 10 = 18%, 11+ = 15%.
- **Income calculator**: property tab (city Toronto / GTA / USA, type studio to 3BR+, nightly rate $50 to $1,500 default $180, occupancy 50 to 95% default 72%, cleaning fee default $80, average stay 3.5 nights, gross = rate x 30 x occupancy, net = gross + cleaning revenue - fee); vehicle tab (type economy to luxury, daily rate $20 to $500 default $95, days rented 0 to 30 default 18, monthly insurance default $200, net = gross - fee - insurance); annual = monthly x 12; CAD; "Estimates are illustrative" note.
- Service lists: 8 property services, 5 vehicle services, 5 investor steps, 6 concierge experience tags (boat rentals, club access, event tickets, airport transfers, exotic cars, private chefs).
- Hero word reel and BOOOK reveal, "Book with more" tagline, TripleO divider, footer copy, guest perks, how it works, about stats and values, legal texts (to be reviewed).
- Brand: black `#0A0A0A`, gold `#C9A84C`, sand `#E8E0D4`, muted `#F5F3F0`, square corners, BOO**O**K wordmark with the gold third O.
- SEO: title template "%s | BOOOK", default title and description, keyword list, LocalBusiness JSON-LD (Airbnb management, STR management, Turo vehicle management, concierge), domain `boook.ca`.
- Public URLs to keep: `/`, `/book`, `/owners` (+ anchors `#property-owners`, `#vehicle-owners`, `#investors`, `#concierge-partner`), `/contact`, `/terms`, `/privacy`, and the six redirects.

## Quality notes (bugs, security, SEO, speed)

1. **Admin secret is public.** `NEXT_PUBLIC_ADMIN_KEY` is documented as "same as ADMIN_SECRET", and every `NEXT_PUBLIC_*` value is compiled into the browser bundle; `NEXT_PUBLIC_ADMIN_PASSWORD` is compared in the browser. Anyone can read both from the JS and call the admin API (create, edit, delete listings, read every inquiry with names, emails and phones). Rotate the values in the Vercel project now and take `/admin` offline until the port; the new admin is hub SSO with 2FA.
2. Admin PATCH routes merge any JSON body into the record (no field allow-list); POST takes any body as a listing.
3. **Inquiries are lost** (JSON file writes on a serverless host). Every lead to date is gone unless it came by WhatsApp.
4. **Testimonials look invented** (three quotes with first name and initial, five stars, no source). Remove or replace with real, sourced reviews; never mark up ratings without real reviews.
5. Every page is a client component (`"use client"` on `/book`, `/owners`, `/contact`, `/terms`, `/privacy`, `/admin`): no per-page title, description or canonical; the root canonical `https://boook.ca` applies to every page. No sitemap, no robots, no OG image, no 404 page, `/admin` not noindexed.
6. Listing images are hot-linked Unsplash stock photos; listings are samples shown as bookable. Mark them as samples or hide them until real inventory exists.
7. The shared business WhatsApp number is hard-coded 6 times. It does not match the Almash shared line on the owner's records (one digit differs): confirm before it goes into settings. Two different desk addresses (info@ and hello@).
8. `typescript.ignoreBuildErrors: true`. Inline `<style>` blocks in components (CSP nonce needed after the port). Estimated total multiplies nightly price by guests (wrong for properties priced per night).
9. No secrets committed (only `.env.local.example` with placeholders).

## Keep, upgrade, replace

| Existing piece | Decision |
|---|---|
| Pages, copy, URLs, redirects, look (hero reel, wordmark, gold, square corners) | Keep. Move into the `(site)` route group; pages become server pages with client islands, each with its own metadata. |
| `/book` marketplace with five categories | Keep the URL and filters; listings move to the database (categories as a setting, properties first-class, the other four as "experience" items); each listing gets its own page. |
| Inquiry modal, contact form, partner form | Upgrade: same fields, post to the capture endpoint (lead + stay request or enquiry in the Boook DB, Turnstile, consent, confirmation email), then the hub contract. Fix the estimate maths (per night, per person or per unit by price unit). |
| Fee tiers and income calculator | Keep the numbers as settings; the calculator becomes the Earnings calculator row, the tiers feed the management agreement and owner statements. |
| Owners page (property, vehicle, investor, concierge partner) | Keep; property owners in R4 as planned, vehicle owners and concierge partners as added rows. |
| Admin page and JSON API | Replace with the ported Admin portal (hub SSO); keep the listing fields and inquiry statuses. |
| 56 sample listings | Keep as sample items only (flagged, out of search) until real ones are loaded. |
| Testimonials | Remove until real reviews exist (Reviews rows). |
| Vercel analytics, unused hero, shadcn starter, unused API route | Remove. |

## Side branches on GitHub

Read 2026-11-15. The inventory above is of `main` at `3fd5af02`; these branches were checked against it and against `almash-rebuild`.

### Side branch claude/review-boook-project-SmWPu
Its last commit (`14c2fd7`, "Improvements from second prompt review") is already in `main`, so everything on it is covered by the inventory above and by `almash-rebuild`. Nothing to port.

### Side branch v0/info-b03afaa7
Its last commit (`c8bba00`, "Add README.md") is the base `main` grew from, so it is fully in `main`. Nothing to port.

### Side branch boook-site-changes
One v0 commit (`0dda462`, "restructure BOOOK site with new components and animations"), 12 March 2026, never merged; `main` then rebuilt the same pages its own way two days later. Item by item:

| Item on the branch | Decision |
|---|---|
| Split CTA banner (Start Earning for owners, Browse and Book for guests) with slide-in motion | Already in almash-rebuild (`src/features/site/home/cta-banner.tsx`, same copy and motion). |
| Stats as a scrolling marquee ("7+ Years Property Rental ... GTA + USA Markets") | Already in almash-rebuild (`social-proof.tsx`, CSS marquee that pauses on hover). |
| How it works on black, "You List, We Manage, You Earn" with short copy | Already in almash-rebuild (`how-it-works.tsx`, same copy). |
| Services cards with the short copy ("Full-service Airbnb management. Listing to payout." and the rest) | Already in almash-rebuild (`services-section.tsx`). |
| TripleO divider (three small circles) between sections | Already in almash-rebuild (`TripleO`, used on the home page and the footer). |
| Gold middle O in the wordmark in the nav | Already in almash-rebuild (wordmark with the gold O on the site, the 404 page and statements). |
| WhatsApp button: brand icon, appears after 3 seconds, "Chat with us" tooltip | Already in almash-rebuild (`whatsapp-button.tsx`), wired to the shared number from settings instead of the branch's placeholder number. |
| Income calculator, property and vehicle tabs with the same defaults | Already in almash-rebuild (`Calculator.tsx`, numbers from Admin settings). |
| Footer links to `/owners#property-owners`, `#vehicle-owners`, `#investors`, `/book`, `/#calculator` | Already in almash-rebuild (footer and owners page sections). |
| Older word-reel hero (`hero-animation.tsx`, words night to experience, GSAP pinned scroll) | Not worth porting: superseded by the hero `main` and almash-rebuild use (same reel, ending in the gold O and the wordmark). |
| New testimonials (named people, five stars) | Not worth porting: invented reviews (quality note 4); removed until real reviews exist. |
