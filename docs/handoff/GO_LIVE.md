# BOOOK go-live

> **Cards run on Airwallex (REQ-064, owner, Dec 2026; Helcim and Stripe were dropped).** One joint Almash Airwallex account: make a scoped API key (allow the server IP), set `AIRWALLEX_CLIENT_ID`, `AIRWALLEX_API_KEY` and `AIRWALLEX_WEBHOOK_SECRET` in the server env file (production defaults `PAYMENTS_PROVIDER` to `airwallex`; `AIRWALLEX_ENV=demo` uses the sandbox), add the webhook URL `https://boook.ca/api/webhooks/airwallex` (events: payment_intent.*), and after the first deploy upload the Apple Pay domain file from the Airwallex dashboard. Until the keys exist cards are off and the offer shows the Interac e-Transfer steps. The Helcim note below applies only if Helcim is switched on again.

> **Owner rule 2026-11-24: cards run on Helcim only; nothing runs on Stripe.** Skip every Stripe step below. Instead: in the Helcim account, make an API token (General permissions) and copy the webhook verifier token; put `PAYMENTS_PROVIDER=helcim`, `HELCIM_API_TOKEN`, `HELCIM_VERIFIER_TOKEN` (and `HELCIM_TERMINAL_ID` if there are several) in the server env file and point Helcim's webhook at `/api/webhooks/helcim`. Until then cards are off and every pay page shows the Interac e-Transfer steps. Payouts are sent by e-Transfer from Admin To dos (no payout accounts).


What it takes to put boook.ca live on the Almash server, in order. Only the clicks a person must make are owner steps;
everything else Claude does by API once the sign-in exists. Nothing has been deployed and no DNS record was changed.

State: releases 1 to 4 and the R48 port (`docs/releases/r48.md`) on branch `almash-rebuild`, schema 0044. The release
checks are in the section "Checks" below; the security audit against `docs/almash-port/security-checklist-reel.md` is a
separate pass and must be done before the DNS switch.

## Owner clicks, in order

| # | Area | Exactly what to click | Browser or laptop on | Unblocks |
|---|---|---|---|---|
| 1 | Old site | In the old hosting project, change `ADMIN_SECRET`, `NEXT_PUBLIC_ADMIN_KEY` and `NEXT_PUBLIC_ADMIN_PASSWORD` to new random values (or take it down). They were readable in the old site's JavaScript | Yes | Safety now |
| 2 | Domain and DNS | Sign in to Cloudflare when Claude asks. If `boook.ca` is not a Cloudflare zone yet, replace the two nameservers at the registrar with the two Cloudflare shows. Claude then makes every record by API: `@`, `www`, `api` (proxied) to the Almash server, the email records (SES DKIM, SPF, DMARC at p=quarantine), the BIMI record pointing at `https://boook.ca/brand/boook-bimi.svg`, the Search Console record, SSL Full (strict), the Turnstile widget | Yes | Everything below |
| 3 | Hub and hosting | Open the Almash hub, approve your own BOOOK Admin membership; in GitHub (repo settings, Environments, `production`) confirm `DEPLOY_HOST` when Claude asks | Yes | Staff sign-in, deploys |
| 4 | Payment account | Sign in to the BOOOK Stripe account. Developers, API keys, Create restricted key (write: Checkout Sessions, Payment Intents, Refunds, Customers, Setup Intents, Webhook Endpoints, Connect accounts, Transfers), paste it once. Turn on Connect (Express, Canada). Ask Stripe support to turn on extended card holds if the account qualifies (holds then last up to 30 days; without it the site renews each hold every 6 days by itself). Claude makes the webhook endpoint by API | Yes | Stays, deposits, charges, tips, owner payouts |
| 5 | Email | Sign in to AWS when Claude asks and press Submit on the SES production access form (Canada Central). | Yes | Every email |
| 6 | Google | Sign in once so Claude can add the Search Console property and make the Drive API key (Drive photo import, public folders only); claim the BOOOK Business Profile | Yes | Search data, Drive import |
| 7 | After the first deploy | In Admin, Settings, confirm the money defaults listed in `docs/releases/r48.md` (charge amounts, the 30-day hold, tips split, the $25 birthday credit). In Admin, Terms updates, publish the first notice once the lawyer has read the terms | No (any browser) | Honest defaults |
| 8 | Apps (separate track) | Almash Corp D-U-N-S number, then the Apple Developer Program and Google Play Console organisation accounts in Almash Corp's name, the Expo account, the Firebase project (see OWNER_STEPS) | Yes | Store apps and phone alerts |

Then Claude, with no further click: writes `/opt/almash/env/boook.env`, creates the database `boook` and runs migrations
0001 to 0044, starts the slim Auth, REST and Storage set, registers `boook` on the hub (role map, service keys, the shared
line), installs the Caddy site and the minute timer, runs the CI `deploy` job from `main`, checks `/api/health`
(schema 0044), points DNS at the server, submits the sitemap and posts the update.

## Environment variables

Server env file `/opt/almash/env/boook.env` (names in `.env.example`). Every value is missing today because the file has
not been written.

### Required

| Variable | What it is | Waits for |
|---|---|---|
| `APP_ENV`, `APP_URL`, `ALMASH_BIZ` | `production`, `https://boook.ca`, `boook` | Nothing |
| `DATABASE_URL` | The `boook` database on the server | Claude, on the server |
| `SESSION_SECRET`, `TICK_SECRET`, `LINK_SIGNING_KEY`, `VISITOR_SALT` | Random values | Claude, generated on the server |
| `HUB_PUBLIC_URL`, `HUB_INTERNAL_URL`, `HUB_ISSUER`, `SSO_AUDIENCE`, `INTERNAL_KEY_ID`, `INTERNAL_KEY_SECRET`, `HUB_KEY_ID`, `HUB_KEY_SECRET` | The hub and the keys both ways | Step 3 |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET` | Bot check on public forms. The site key is public and read when a page loads (`/api/site-key`), never at build time | Step 2 |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `SES_CONFIGURATION_SET`, `EMAIL_FROM` | Email | Step 5 |
| `PAYMENTS_PROVIDER` (`stripe`), `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Payments, holds, refunds, tips, payouts | Step 4 |
| `STORAGE_ENDPOINT`, `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY` | Private files (photos, evidence, IDs). In production uploads are off without them. `STORAGE_BUCKET=boook-private` (migration 0045 makes it private) | Claude, the storage service on the server |

### Optional (each feature runs on its fake, or says it is off, until set)

| Variable | Feature |
|---|---|
| `AI_API_KEY`, `CLOUDFLARE_ACCOUNT_ID` (or `AI_API_BASE`) | The staff assistant and the blog writer use the paid API (REQ-086); without it the assistant answers from the guide sections and no post is written |
| `GOOGLE_API_KEY` | Drive photo import (step 6) |
| `INDEXNOW_KEY`, `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` | IndexNow, Search Console sync |
| `APP_APPLE_TEAM_ID`, `APP_ANDROID_CERT_SHA256`, `FCM_SERVICE_ACCOUNT` | Universal links and phone alerts for the store apps |

Never set in production: `PAYMENTS_PROVIDER=fake`. `LOCAL_FILES_DIR` is `/data/files` on the server (the Almash compose file sets it): uploads stay there across releases.

## Checks

Local checks run on this build (the machine runs only types, lint on changed files, unit tests and the touched DB
tests; the production build and the full suite run in GitHub CI):

- Unit tests: the new adapters (assistant, Drive), the photo standard, the mobile API contract, the app's API client and
  the ledger package drift test pass.
- Email check: every template renders in the BOOOK theme with no other brand named.
- Full CI (types, lint, migration guard, unit, DB suite, build, smoke, contract, SEO audit, e2e, audit): see the
  draft pull request `almash-rebuild` to `main` and `docs/almash-port/NEXT.md` for the latest result.

Go-live waits for: a green CI run on that pull request, the security audit, then the owner clicks above.

## Not in this build

- Social posts are planned and approved here; posting to Instagram, TikTok and Facebook is by hand until their API keys
  exist (no post goes out unapproved either way).
- Taking arrival photos inside the store app (the site's stay page takes them on a phone; the app opens it).
- Short social video, marketing photo scenes and ad automation (need the Meta and Google Ads keys).

## Round 4 (2026-11-25)

No new owner step. Check-ins and the owner steps run from the minute job as soon as the build is deployed; an Admin can change the check-in settings on Staff > Check-ins.
