# Boook knowledge base

Seed for a fresh session. Read `CLAUDE.md` first. Last updated at the end of R1.1 (2026-11-13).

## State

- R1 is built and passes every local check (`docs/releases/r1.md`). Nothing is deployed. Hosting: Next standalone on the Almash server (`docs/hosting/README.md`).
- R1.1 (`docs/releases/r1-1.md`) closed the R1 leftovers that need no server. Each R1 row's state is in `docs/handoff/BUILD_PLAN.md` (edit `scripts/plan/r1-status.txt`, run `python3 scripts/plan/mark.py r1 'Rows in R1'`).
- Next: R2 (offers, pricing and taxes, Stripe, deposit holds, agreement, guest portal, iCal).
- Shared phone line: never typed here. Read from the hub (`src/server/line.ts`), stored in setting `phone_e164`, buttons hidden until set.
- Careers: fixed feed `https://almash.ca/api/careers/roles?business=boook` (`src/server/careers.ts`).
- Open owner steps: `docs/handoff/OWNER_STEPS.md`.

## Routes

| Route | What |
|---|---|
| `/`, `/owners` (+ `#property-owners`, `#vehicle-owners`, `#investors`, `#concierge-partner`), `/contact`, `/terms`, `/privacy` | The existing pages, kept. Redirects kept: `/for-owners`, `/for-vehicles`, `/for-investors`, `/concierge`, `/about`, `/calculator`. |
| `/book`, `/book/<slug>` | Marketplace and one page per listing |
| `/rentals`, `/rentals/<type>/<place>`, `/rentals/<type>/monthly/<place>` | Place pages behind the quality gate |
| `/careers`, `/my-request/<token>`, `/unsubscribe` | Careers from the hub; the guest's request; unsubscribe result |
| `/staff/*`, `/admin/*` | The portal (hub sign-in) |
| `/sso/start`, `/sso/callback`, `/sso/logout` | Hub single sign-on |
| `/internal/v1/*` | The hub contract (signed requests only) |
| `/api/capture`, `/api/game`, `/api/track`, `/api/unsubscribe`, `/api/tick`, `/api/health`, `/healthz`, `/api/webhooks/ses` | Forms, prize draw, beacon, unsubscribe, the minute tick, health, SES bounces |
| `/robots.txt`, `/sitemap.xml`, `/og`, `/llms.txt`, `/llms-full.txt`, `/indexnow.txt` | SEO files |

Removed: `/admin` client page with a browser password, `/api/admin/*`, `/api/inquiries`, `/api/listings`.

## Forms

All post to `/api/capture` and land in `app.capture`: stay request (`stay_request`), contact (`contact`), concierge partner (`concierge_partner`), prize claim (`game_claim`). Missed calls use the same function (`missed_call`). Turnstile when a site key is set; 10 an hour per address per form.

## Database (schema `app`, 16 migrations)

Tables: `schema_marker`, `staff`, `revoked_sessions`, `sso_jti`, `local_admin`, `audit_log`, `notification_outbox`, `email_suppression`, `rate_limit_hits`, `live_topic`, `visitor_signal`, `lead`, `lead_note`, `alert`, `alert_prefs`, `alert_rule`, `todo`, `activity`, `brand`, `call_script`, `phone_thread`, `phone_call`, `phone_message`, `phone_note`, `contact_consent`, `gsc_*` (5), `setting`, `city`, `area`, `property_type`, `listing`, `customer`, `booking`, `booking_note`, `calendar_block`, `game_prize`, `game_play`, `indexnow_queue`, `action_once`.

The old site had no database (two JSON files), so there was no data to move and no baseline migration.

Rules worth knowing: every server call is one function that takes and returns JSON (`src/lib/db/repo.ts` `rpc`); staff calls go through `app.door`; RLS is on everywhere with no browser grants; `app.listing.exact_address` is returned by no public function; stays hold `[check_in, check_out)`.

## Env var names

See `.env.example`. No `NEXT_PUBLIC_*` variable exists: one build runs in any environment.

## Scheduled

`POST /api/tick` every minute: `alerts` (unassigned leads, waiting requests, clean-up), `outbox` (email), `indexnow` (every 5 minutes, only with a key).

## Integrations

Almash hub (SSO, contract, careers feed), SES and Resend (email), Cloudflare Turnstile, IndexNow. Not yet: Search Console sync, Stripe, storage.

## R1 rows against the existing site

| Row | Mark |
|---|---|
| One app for site and portals, pages, URLs, redirects, look | exists, upgraded |
| Marketplace, inquiry modal, contact form, partner form | exists, upgraded (database, capture, emails, fixed estimate) |
| Admin page and JSON API | exists, replaced with the portal behind hub sign-in |
| Fee tiers, income calculator | exists, upgraded (read from settings) |
| Testimonials, Vercel analytics, unused starter | removed |
| Listings table, listing pages, stay requests, calendar, leads, to-dos, alerts, activity, signals, email outbox, hub contract, SSO, phone lookup and scripts, place pages, sitemap, IndexNow, prize game, careers | new |
