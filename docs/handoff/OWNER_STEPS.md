# Owner steps for Boook

> **Cards run on Airwallex (REQ-064, owner, Dec 2026; Helcim and Stripe were dropped).** One joint Almash Airwallex account: make a scoped API key (allow the server IP), set `AIRWALLEX_CLIENT_ID`, `AIRWALLEX_API_KEY` and `AIRWALLEX_WEBHOOK_SECRET` in the server env file (production defaults `PAYMENTS_PROVIDER` to `airwallex`; `AIRWALLEX_ENV=demo` uses the sandbox), add the webhook URL `https://boook.ca/api/webhooks/airwallex` (events: payment_intent.*), and after the first deploy upload the Apple Pay domain file from the Airwallex dashboard. Until the keys exist cards are off and the offer shows the Interac e-Transfer steps. The Helcim note below applies only if Helcim is switched on again.

> **Owner rule 2026-11-24: cards run on Helcim only; nothing runs on Stripe.** Skip every Stripe step below. Instead: in the Helcim account, make an API token (General permissions) and copy the webhook verifier token; put `PAYMENTS_PROVIDER=helcim`, `HELCIM_API_TOKEN`, `HELCIM_VERIFIER_TOKEN` (and `HELCIM_TERMINAL_ID` if there are several) in the server env file and point Helcim's webhook at `/api/webhooks/helcim`. Until then cards are off and every pay page shows the Interac e-Transfer steps. Payouts are sent by e-Transfer from Admin To dos (no payout accounts).


Only what needs the owner's own account, payment or decision. Everything else is done in the repo. Nothing here needs the laptop on until deploy day.

## Now (security)

1. **Lock the old admin.** In the old hosting project's environment settings, change `ADMIN_SECRET`, `NEXT_PUBLIC_ADMIN_KEY` and `NEXT_PUBLIC_ADMIN_PASSWORD` to new random values and redeploy, or take the old site down. The old values were readable by anyone in the site's JavaScript. The new code has no admin key at all: Admin is behind the Almash hub sign-in with two-step sign-in.
2. Treat every inquiry sent through the old site as lost (they were written to a file the host discards). Any that reached you by WhatsApp or email are the only copies.

## Before the first deploy

3. **Domain on Cloudflare** (DNS and proxy only). If `boook.ca` is not there yet, change the nameservers at the registrar to the two Cloudflare names.
4. **Phone number: nothing to type here.** Every Almash business uses the one shared line, and this site reads it from the hub's settings (`https://almash.ca/api/line`, or a signed push from the hub). The old site's own number is not used anywhere. The Call, Text and WhatsApp buttons stay hidden until the hub provides the number, then appear everywhere within ten minutes. Owner step: enter the shared number once at the hub.
5. **Confirm the desk address.** The site used both `info@` and `hello@`. Default now: `hello@boook.ca` everywhere (setting `contact_email`), with `info@` forwarding to it.
6. **Resend account** (fallback email), if Boook has none: sign up; the rest is done for you.

## On deploy day (browser needed once)

7. **Search Console.** Sign in to Google once so the Domain property can be added, then click Allow on the connect screen. The tables and the Admin, SEO panel are ready; the daily sync is the first item of the next release.
8. **Google Business Profile.** Claim or create the Boook profile; Google's verification is yours.

## Before the first paid stay

- **Stripe.** One Stripe account for Boook. Add the restricted live key, the webhook secret and `PAYMENTS_PROVIDER=stripe` to the server env; point the webhook at `https://boook.ca/api/webhooks/stripe` (events: checkout.session.completed, checkout.session.async_payment_failed, payment_intent.payment_failed, charge.dispute.created). Until then payments stay off in production.
- **Taxes.** Admin, Taxes holds the starting rules: HST 13% on nights and fees; Toronto accommodation tax 6% on nights for stays up to 27 nights. Have your accountant confirm the rates, the 27 night limit and whether HST applies to stays of a month or more.
- **Stay agreement.** Version 2026-11 is a plain-words draft, marked not reviewed. A lawyer should read it and the cancellation tiers.
- **Deposit and cancellation defaults** (Admin, Settings): $500 hold placed 48 hours before check-in; offers open 48 hours; refunds of 100% at 14 days, 50% at 7 days, nothing later.
- **Listing site calendars.** For each real listing, open Admin, Listings: copy its calendar address into Airbnb and VRBO, and paste their calendar addresses back.

## Before the first owner is paid (R4)

- **Stripe Connect.** In the Boook Stripe account, turn on Connect (Express accounts, Canada) once; that is a button in the Stripe dashboard. Add these events to the existing webhook at `https://boook.ca/api/webhooks/stripe`: `account.updated`, `transfer.created`, `transfer.updated`, `transfer.reversed`. Until Connect is on, Finance pays owners by bank transfer and records the reference on Payouts.
- **Management and partner agreements.** Versions `mgmt-2026-11` and `partner-2026-11` are plain-words drafts marked not reviewed. A lawyer should read both.
- **Defaults to confirm** (Admin, Settings; the full list is in `docs/releases/r4.md`): the cleaning fee pays the crew (`owner_cleaning_fee_to` = boook); damage charges go to the owner; statements drafted on the 3rd, paid 2 days after Finance sends them (the agreement promises within 10 days); BOOOK may spend up to $250 on one repair without asking; refunds above $500 need a second Admin; partners earn 5% of nightly revenue on a referred guest's stay and $250 per referred owner gone live; urgent owner texts for stays within 2 days, at most 3 texts a day per person.
- **Vehicle owners.** The owner account adds properties only. Vehicle owners stay on the enquiry form until you decide whether they get accounts too.

## R48 port (2026-11-20)

- **Almash Corp D-U-N-S number.** Apple needs it for an organisation account. Request it free at Apple's D-U-N-S lookup page with Almash Corp's legal name and address (about 5 business days).
- **Apple Developer Program** (organisation, Almash Corp, USD 99 a year) and **Google Play Console** (organisation, USD 25 once), both in Almash Corp's name, separate from every other brand's accounts. Then an **Expo** account (free) owned by Almash Corp; Claude links the project and the store keys by API.
- **Stripe extended holds.** Ask Stripe support whether the BOOOK account qualifies for extended authorisations (holds up to 30 days). Without it nothing breaks: the site renews each deposit hold every 6 days (`deposit_reauth_days`).
- **Google API key** for the Drive photo import (public folders only), made in the Google step of GO_LIVE.
- **Optional: Anthropic API key** for the staff assistant's worded answers. Without it the assistant answers from the guide.
- **BIMI.** The mark is `public/brand/boook-bimi.svg` (the gold O on black). Most inboxes show it only with a mark certificate (a CMC needs no trademark, a VMC needs a registered one). Say which, or skip it: DMARC and the record are set either way.
- **Defaults to confirm** (Admin, Settings; list in `docs/releases/r48.md`): smoking $250, extra cleaning $150, keys not returned $150, overstay $50 an hour, extra guests $50 a guest a night, party $500; owners get 100% of damage and keys, 50% of smoking and party, their own split of overstay and extra guests; guests have 3 days to answer a charge; holds kept up to 30 days; tips 10, 15 or 20 percent, half to the salesperson; a $25 birthday credit valid 60 days.

## Apps (iOS and Android)

The store app is now the Expo app `apps/boook-native/` (real native screens on the mobile API; README there). The older Capacitor shell `apps/boook/` stays until the first Expo build is approved. Guides: the guide is `docs/apps/publish.md` and the listing notes are `docs/apps/store-listing.md`. What needs you:

- Almash Corp's Apple Developer Program and Google Play Console accounts (enrol or confirm), and a Firebase project for alerts.
- The secrets listed in `docs/apps/publish.md` step 6 (GitHub) and three lines in the server env: `APP_APPLE_TEAM_ID`, `APP_ANDROID_CERT_SHA256`, `FCM_SERVICE_ACCOUNT`.
- Then run the `apps` workflow once: it uploads to TestFlight and Play Internal testing.
- The icon is a plain B over a gold bar on black, drawn by `apps/boook/scripts/gen-assets.mjs`. Say so if you want a designed mark instead.

## Place facts for search pages

- Cities are now the province's official list of 444 Ontario municipalities (kit 0.1.3). A place page is indexed only when its city has a population and coordinates from a source you can name: enter them in Admin, SEO, City facts (the 2021 census profile is the usual source). Until then place pages work and are noindex.
- The 73 neighbourhoods and points of interest in `db/places/ontario.json` carry approximate coordinates and are marked not verified, so no distance is shown from them yet.

## Kit additions asked for

- A hosted payment page that keeps the card (for the deposit hold): this repo has it in `src/lib/payments-local/stripe.ts` until the kit ships one.

## Decisions with a default (change in Admin, Settings)

| Setting | Default now | Why you may want to change it |
|---|---|---|
| `reply_promise` | "We reply within 2 hours" | Kept from the old site. It is a promise in every confirmation email. |
| `check_in_time`, `check_out_time` | 16:00 and 11:00 | Placeholders until you confirm the house standard. |
| `deposit_rule`, `cancellation_rule` | empty | The call scripts and FAQ say "ask the team lead" until these are written. |
| `game_enabled` and the prize table | on; 5%, 10% and 15% off a first stay, code valid 7 days | The prize wheel collects emails. Staff apply the code by hand when they answer a request (offers and payment arrive in R2). Change or switch off if the discounts do not suit. |
| `samples_visible` | on | The 56 sample listings from the old site show with a "Sample listing" label until real ones are loaded. Switch off to hide them all. |
| `fee_tiers`, `calculator` | The old site's numbers | Shown on the owners page and the income calculator. |

## Flagged, not verified

- **Experience claims** kept from the old site: "7+ years property rental", "9+ years maintenance", "5+ years vehicle rental", "GTA + USA markets" (home page marquee and contact page). Confirm or tell us to remove them. No new claims were added.
- **Testimonials** were removed: the three quotes had no source. Reviews return when there are real, sourced ones.
- **Terms and Privacy** texts are the old site's ("Last updated: January 2025"). They need a legal read before stays are paid on the site.
- **Real listings.** None are loaded. Add them in Admin, Listings (real photos only). Place pages appear by themselves when a property type has 3 real listings in a city or neighbourhood.
- **Careers feed.** The page reads Boook's open roles from `https://almash.ca/api/careers/roles?business=boook` (kept 10 minutes) and each Apply button opens the role's own link on almash.ca. When the feed cannot be read the page links to almash.ca/careers.
- **Shared line feed.** `GET https://almash.ca/api/line` answering `{ "phone_e164": "+1..." }` is this build's default for reading the shared number; the hub may instead push it with a signed `POST /internal/v1/settings/line`. Both work.
- **Break-glass admin.** Off until you run `node scripts/break-glass.mjs enable` on the server once (it prints a password and a code secret one time). It only works while the hub cannot be reached, and every use alerts the Admins.
