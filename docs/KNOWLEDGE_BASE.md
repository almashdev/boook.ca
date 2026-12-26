# Boook knowledge base

Seed for a fresh session. Read `CLAUDE.md` first. Last updated at R4 (2026-11-15).

## State

- R1 is built and passes every local check (`docs/releases/r1.md`). Nothing is deployed. Hosting: Next standalone on the Almash server (`docs/hosting/README.md`).
- R1.1 (`docs/releases/r1-1.md`) closed the R1 leftovers that need no server. Each R1 row's state is in `docs/handoff/BUILD_PLAN.md` (edit `scripts/plan/r1-status.txt`, run `python3 scripts/plan/mark.py r1 'Rows in R1'`).
- R2 (`docs/releases/r2.md`): offers, pricing and taxes, sign and pay, payments and refunds, deposit holds, guest accounts, iCal both ways, cancelling, instant book. Row states: `scripts/plan/r2-status.txt`.
- R2a (`docs/releases/r2a.md`): the store app shell (`apps/boook`), the site's app layer (`src/features/app-shell`, `src/lib/native`), phone alerts (`src/server/push.ts`, off until Firebase is set), app links, kit 0.1.3 places (444 Ontario municipalities; place pages index only with named-source facts).
- R3 (`docs/releases/r3.md`, `r3-1.md`): turnovers, deposit review, guest ID, late check-out, guides, academy, deck. Self check-in, claims, maintenance, reviews and chat are still open (R3 rows not marked Built).
- R4 (`docs/releases/r4.md`): property owners and referral partners. Rules: `db/migrations/0029_owners.sql`, `0030_statements_partners.sql`; server: `src/server/owners.ts` (notices, texts, statements and payouts jobs, payout setup), `src/server/notices.ts`, `src/server/actions/{owner,partner}.ts`, `src/integrations/hub-text`. Owner pages `/owner/*` (same emailed-link sign-in as guests), partner page `/partners/portal/<id>/<key>`, referral link `/r/<code>`, public `/list-your-property`, `/partners`, `/owners/guide`, `/partners/guide`. Staff: `/staff/owners`, `/staff/statements`, `/staff/payouts`, `/staff/expenses`, `/staff/partners`, `/staff/approvals`. Row states: `scripts/plan/r4-status.txt`.
- Notices (owner rule): every owner, partner and guest notice is emailed in BOOOK's theme, kept in the account (Updates), sent as an app alert, and texted through the hub's shared line only when urgent (`app.notice`, `app.text_outbox`, setting `notice_texts`).
- Money out: owner statements and partner commissions are paid through the kit's payout queue (Stripe Connect Express) or recorded as a bank transfer by Finance. Refunds above `refund_finance_limit_cents` wait for a second Admin.
- Next: the R4 rows still open (AI photo studio, social and ads, rewards, staff assistant, commissions and KPIs, company statement), the R3 leftovers, then R5.
- Stays: every rule is in `db/migrations/0020_r2_stays.sql`; the server side is `src/server/stays.ts` (payments through the kit adapter, feeds, reminders) and `src/server/actions/guest.ts`. Guest pages: `/offer/<token>`, `/account`, `/account/stays/<number>`. Staff: `/staff/now`, `/staff/money`, `/staff/requests/new`, `/admin/taxes`.
- Check-in details rule: `app.checkin_details` is the only function that returns the exact address or the access code, and only for a signed, paid stay inside the window.
- Shared phone line: never typed here. Read from the hub (`src/server/line.ts`), stored in setting `phone_e164`, buttons hidden until set.
- Careers: fixed feed `https://almash.ca/api/careers/roles?business=boook` (`src/server/careers.ts`).
- Open owner steps: `docs/handoff/OWNER_STEPS.md`.

## Routes

| Route | What |
|---|---|
| `/`, `/owners` (+ `#property-owners`, `#vehicle-owners`, `#investors`, `#concierge-partner`), `/contact`, `/terms`, `/privacy` | The existing pages, kept. Redirects kept: `/for-owners`, `/for-vehicles`, `/for-investors`, `/concierge`, `/calculator` (`/about` is now a page of its own). |
| `/book`, `/book/<slug>` | Marketplace and one page per listing |
| `/rentals`, `/rentals/<type>/<place>`, `/rentals/<type>/monthly/<place>` | Place pages: every one with a real property on it is offered to search |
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

`POST /api/tick` every minute: `alerts`, `outbox` (email), `stays` (offers that ended, reminders, check-in details), `notices` (owner, partner and guest notices to email and app alerts), `texts` (urgent texts to the hub), `feeds` (listing site calendars), `deposits` (every 5), `payouts` (every 5), `owner-money` (hourly: statement drafts on the statement day, payouts with no account, Monday summaries), `indexnow` (every 5, only with a key), `line` (every 10, the shared phone line from the hub), `housekeeping` (every 15). `?job=<name>` runs one job now.

## Integrations

Almash hub (SSO, contract, careers feed, shared line), SES (stay, payment, account, staff mail) and Resend (marketing only), Stripe (hosted payment page, webhook, holds through the kit adapter), listing site calendars (iCal), Cloudflare Turnstile, IndexNow. Not yet: Search Console sync, storage.

Agents (REQ-050): one per staff role, off until an Admin switches it on (/admin/agents). Rows and briefs in `docs/agents/`, hooks `app._agent_work` and `app._agent_own` in `db/migrations/0127_role_agents.sql`, the runner's address `POST /api/agent`. Every limit of an agent's tool is in `app._agent_rule` (`0151_agent_guards.sql`), which runs before the door: a new tool that writes, or reads a person's record, gets its rule there. A new kind of record that shows a guest or an owner gets its line in `app._agent_people` (one person per item). After a change in `docs/agents/`, add a migration with the output of `node node_modules/@almash/kit/bin/agents-sql.mjs` (`npm run check:agents` fails without it).

## R1 rows against the existing site

| Row | Mark |
|---|---|
| One app for site and portals, pages, URLs, redirects, look | exists, upgraded |
| Marketplace, inquiry modal, contact form, partner form | exists, upgraded (database, capture, emails, fixed estimate) |
| Admin page and JSON API | exists, replaced with the portal behind hub sign-in |
| Fee tiers, income calculator | exists, upgraded (read from settings) |
| Testimonials, Vercel analytics, unused starter | removed |
| Listings table, listing pages, stay requests, calendar, leads, to-dos, alerts, activity, signals, email outbox, hub contract, SSO, phone lookup and scripts, place pages, sitemap, IndexNow, prize game, careers | new |
