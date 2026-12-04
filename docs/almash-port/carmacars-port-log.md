# CarmaCars port log

Each time CarmaCars ships, the fixes that belong to the shared platform are ported here and this log says through which CarmaCars commit. Read it first the next time: port only what CarmaCars changed after the commit below.

**2026-12-04: selected brand-side commits of origin/r50-hotfix2 `39201742` are ported (round 6 below); the rest of that branch is not yet reviewed.** **Ported through CarmaCars `carmacars/carmacars` origin/r50-int `f363f2ab` and origin/r51-booking `a3aa34c9` (2026-11-24): release 50 (hotfix 3650, 3700 to 3820) and release 51 booking (3900). Not yet: origin/r51-guide (`eb44daf1`, Guide me, 3950).** Before this: `ac859ff3` (hotfix 3420, 3430, release 49), then release 48 (`docs/changes/*r48*`, `docs/almash-port/progress.md`).

## 2026-12-04 port, kit 0.2.0, round 5 and round 6

**Kit 0.2.0 vendored from the almash repo main `bcce247` (`packages/kit/VENDORED_FROM`; it replaces kit 0.1.7 and all its local patches, and a diff found nothing that existed only here). Round 5 follows the reference brand's commit `ee0a62f`. Round 6 read CarmaCars origin/r50-hotfix2 `39201742`, brand side only.** Branch `port-dec4`.

| Item | Here |
|---|---|
| Kit 0.2.0 re-vendor (Almash REQ-049, REQ-056, REQ-046) | done: `packages/kit` (file modes kept), `package-lock.json`; no brand code broke (types, lint and unit tests pass unchanged) |
| Site errors: the server's own errors and real browser crashes kept, one crash To do per error signature, closed after 24 quiet hours (4701, 5052) | done: migration `0057_r50_self_heal.sql`, `src/instrumentation.ts`, crash logging on the beacon's `client_error` in `src/app/api/track/route.ts` (BOOOK has no `/api/client-error`), job `crash_sweep` |
| Self-healing: engine every minute, fix library, escalation once, money never, Admin > Self-healing (4800, 4801) | done: same migration, `src/app/api/tick/route.ts` through kit `tickWithHeal`, `src/app/admin/self-healing/page.tsx`, `src/server/actions/heal.ts`, Admin menu link (`src/features/portal/ui.tsx`), help entry, Admin guide section |
| The Admin's quiet inbox: at once only when chosen, 3 an hour, the rest in one 07:00 email (5051, 5063) | done: same migration (the outbox now keeps the template code: `app.outbox_queue`, `app.outbox_queue_once`, `src/server/mail.ts`), `admin_digest` email in BOOOK's layout (`emails/src/templates.ts`, `emails/catalogue.json`), job `admin_digest`, Settings **Emails to you** (`src/app/admin/settings/page.tsx`), Admin guide section |
| tsconfig path for `@almash/kit/heal/ui` | n/a: BOOOK resolves the kit through its package exports; `tsc` passes without a path |
| Helcim confirm limit keyed on the front door's address | done before: `src/app/api/payments/helcim/confirm/route.ts` already uses `rateIp` and kit `addressKey` |
| Connector tools site_errors, site_health, heal_status | n/a: no Admin connector in this build |
| REQ-178 one-tap new terms at sign-in (c5819ba7, 936d6d5b, de5a91bb) | done: **Accept new terms** with what changed and the full text one tap away, for guests and owners (`src/features/account/AccountNotices.tsx`) and staff (`src/features/staff/StaffTerms.tsx`); guest guide, content `0059` |
| REQ-172, 173, 174 in the same commit (owner exit terms, buyout, leased car, audit copy) | n/a: car rental only |
| REQ-166 one Not opened alert and one Passed to you per request (b5d47425, 7e075e45, 6f2e163b, 06a04645, 914d9d00) | n/a: BOOOK has no unopened-alert escalation or on-duty hand-off; `app.alert_raise` raises one alert per person, deduped by its key |
| REQ-148, REQ-167 sitemaps from stored rows (460da11c, 256286a7, 41509923, 82b2e135, ce19dbbe) | done: migration `0060_req148_sitemap_rows_stored.sql` (`app.sitemap_rows_refresh`, `app.sitemap_list_stored`), job `sitemap-rows` every 10 minutes, `src/server/public.ts`; a failing job is a self-healing incident instead of CarmaCars' separate To do |
| REQ-148 name the failing file (ee7f4cfc, ad1e961e, ddfd7354) | done: `src/lib/sitemap-guard.ts` keeps the file and the reason in the site's errors besides the 503 and `x-boook-reason`; test `src/lib/sitemap-guard.test.ts`. The usage banners, return alerts and ads facts of ad1e961e and ddfd7354: n/a, car rental only |
| REQ-167 only live pages, skip empty landing pages, unlisted files answer 404 (460da11c, 534dac76, 1e590917, d7eeb4d2, 21dd81f3, ebdc4ceb) | done before: the sitemap lists live real listings and place pages that pass the quality gate (live properties and place facts), so a page with no text never passes; one sitemap file here, so no per-file 404 |
| REQ-542 read failures on Visitors and the live map kept in site errors (38c60cb3, bdcf94e5, 9d174908) | n/a: BOOOK's Visitors page catches no read (a failure throws and `onRequestError` keeps it, 0057); no live map in this build |
| REQ-165 refused Google sign-ins kept in site errors (cbb4364d, 9b018e6c, 54b54084) | n/a: no Google sign-in in this build (customers sign in by emailed link) |
| REQ-667, REQ-612, REQ-680 crawlers never get the Busy 503, off-market pages 410 (d0b957ff, 214e1902, c07fb854, 992a8d46) | n/a: no render gate here (no Busy 503 for any page) and no off-market page classes (places outside the market and old model years are car rental pages) |
| REQ-186 drawn e-signatures (cf122abc, ab761556, 265bd8d6, a48720ca) | done: migration `0061_req186_drawn_signatures.sql`, `src/features/site/SignaturePad.tsx` on the offer page and the owner agreement page, a typed name alone refused, the drawing on the owner's signed copy; guest and owner guides, content `0062`. Not ported: the ID comparison (no vision integration) and the place from the IP address (only a salted hash is kept). Partner agreements keep the typed name: queued |
| REQ-118 signed PDFs for every completed agreement | in part: the owner's signed copy prints to PDF with the drawing; a stored PDF per agreement made by a job is queued |
| REQ-671 signing can always finish (f7ceb063, ba7d1b3f, 234ea490) | done: the name and the drawing go in one form post (nothing saves on leaving a field, no ID check to wait for); the database names the missing step |
| REQ-037 dispute pack carries the signed agreement (9f385af8) | queued: BOOOK's charge evidence keeps the signing time, not the signed text and drawing |
| REQ-180 (test and suppressed addresses never mailed) | not needed: notification_outbox_guard from kit 0.1.2 already covers every outbox insert |
| REQ-181, REQ-182 (owner names never public) | done: kit 0.2.1 vendored from almash main `ead64df` (`packages/kit/VENDORED_FROM`); the SEO audit in the smoke run fails a public page or sitemap file that names an owner (kit default hashes, nothing to pass), and `emails/check.ts` runs kit `privateName` over every rendered email |
| REQ-151, REQ-152, REQ-541, REQ-707, REQ-154 | waits for kit 0.2.x (port lead thread) |
| Fresh-eyes review fixes | the beacon's crash rows: path must start with `/` and be at most 300 characters, emails and phone numbers masked (kit `maskPersonal`), at most 10 an hour per address, since the kit's cap of 300 an hour is one for the whole site and server errors share it (`src/app/api/track/route.ts`); server errors masked the same way before `app.site_error_log`, since kit 0.2.1 `serverErrorRow` keeps the message as it is (`src/instrumentation.ts`, raised for the kit); `db/tests/44_self_heal.sql` checks that `app.heal_run_action` refuses an incident marked money and one whose key names money; `0060` skips a sitemap path the store would refuse instead of failing the refresh |
| Smoke fixes | the test card processor now reads `STRIPE_WEBHOOK_SECRET` (`src/server/stays.ts`; since `deef318` it used the default secret, so the signed test payment was refused); the owner email count is 3 since `0048` sends an agreement at approval |
| Checks (2026-12-04, after the merge of main) | text check passed; gitleaks not run (not installed here); learn check passed; eslint clean; `tsc` clean; migration guard passed (62 files, 56 compared with origin/main); unit tests 89 run, 0 failed (schema marker included); kit unit tests 312 run, 308 passed, 4 skipped, 0 failed; kit SQL tests passed; native app types clean; email check passed (87 templates); app check passed; DB suite on a fresh database 969 run, 0 failed; generated types current (160 tables, 591 functions); `next build` passed; smoke, hub contract and SEO audit 311 run, 0 failed; `npm audit --omit=dev` 0 vulnerabilities. End to end with axe at 375 and 1440: no such step in this repo (no `tests/e2e`, not in `ci.yml`); a one-off axe run over 16 public pages failed on every page (footer contrast, gold text on light backgrounds, form labels not tied to their fields, the light sign-in page's white logo, the home hero wider than the screen), all on main before this branch: queued as its own task |

## 2026-11-25 port, round 4 (academy visuals and jokes, calendar invites, calls, townhall slides, check-ins, owner stages)

**Round 4 ported CarmaCars origin/r50-int `adb3c5c2` (4000 to 4002, 4201, 4510 to 4513, 4600, 4620, 5000, 5010, 5011) and the owner's joke rule of 2026-11-24, 2026-11-25.** The kit (vendored from the almash repo, kit 0.1.8, `packages/kit/VENDORED_FROM`) now has the academy visuals (`learn/visuals.tsx`, `learn/icons.ts`, the See it check, pictures of 150 KB or less), the joke rule in `learn/content.ts` (optional, written for its own question, never shared, under 90 characters), `steps/` (the step pipeline words) and `sql/checkins.sql.tmpl` and `sql/steps.sql.tmpl`.

| Item | Here |
|---|---|
| Academy: a See it visual in every section (4201) | done: every section (11) ends with a See it lesson: a simple SVG flow, Do and Do not pairs and an icon list, each with alt text, in BOOOK colours through the portal tokens. No annotated screen yet: those need webp captures of the running build (150 KB or less, checked by `learn check`). |
| Academy jokes per question (owner rule 2026-11-24) | done: the shared pool is gone; 10 of 59 questions have a light wrong answer written for that question (none on guest ID, privacy, money or damage). |
| Monthly check-in visits for long stays (4000 to 4002) | done: migration `0055_checkins_owner_stages.sql` (kit `sql/checkins.sql.tmpl`): a stay of 28 nights or more gets a visit about every 30 days; the guest picks a time on the stay page; Operations, guest support or the crew visit with the property checklist and four photos or more (`/staff/checkins`); a No or damage opens a repair To do. Notices in BOOOK branding (reminder, one follow-up, booked; type Reminders, so the guest may turn them off), a To do and an alert for Operations on the day. Guides: staff, guest. |
| Owner step pipeline (4510 to 4513) | done: the same migration (kit `sql/steps.sql.tmpl`): one pipeline per owner's property (details, photos, agreement sent, agreement signed, sent for review, checked and live), the owner's turn emailed (type Your property), To dos for Sales and Operations, a stall after 3 days alerts the Admins and Sales, the owner told when it is live. Board `/staff/owners/onboarding` (Sales, Operations, guest support: call scripts, nudge once a day; Admin: mark a step done or not needed), the owner's track on the property page. Guides: staff, owner. |
| Calendar invites by email (5000) | n/a here: the weekly staff meeting runs in the hub for all Almash staff and the hub emails each of this build's staff the invite (.ics, updates, cancels); interview invites come from hub Hiring. |
| In-site calls (5010, 5011) | n/a here: in the hub, behind the kit's provider seam, off until the shared Almash LiveKit is configured. |
| Townhall deck slides (4600, 4620) | n/a here: no townhall in this build; the hub's weekly meeting deck covers every business. |
| Admin connector read tools | n/a: no connector in this build. |
| Checks | DB suite on a fresh database: 935 run, 0 failed; types regenerated; `tsc` and eslint on the changed files clean; `check:emails` passed (86 templates); `learn check` passed; unit tests 85 passed (fixed on the way: the round 3 `/admin/investors` page had no help entry); content migrations `0054` (academy) and `0056` (guides, with the crew's check-in section). |

## 2026-11-24 port, round 3 (Helcim card page, Guide me)

| Item | Here |
|---|---|
| Helcim card page (stays, the deposit hold, tips) | done: `0050_helcim.sql` (EJAR's Helcim store, and `helcim` added to `app.payment.provider`, which allowed only stripe, fake and manual), `src/server/helcim.ts`, the card page `/pay/card/<payment id>` with `features/pay/HelcimCard.tsx`, `/api/payments/helcim/confirm` and `/api/webhooks/helcim`. Helcim's answer is mapped onto `paymentEvent` (paid or failed, once per event id) for stays and tips; the guest is a Helcim customer, so the damage deposit hold is a Helcim preauth on the card kept from the stay; refunds, captures, releases and renewals go to Helcim for Helcim payments. Payouts stay manual To dos. With no Helcim keys cards stay off and the offer shows the e-Transfer steps. Helcim's origin is in the CSP on `/pay/card/` only. |
| Guide me (engine, button, preference, runs, step files) | done: `0051_guide_me.sql` (kit `sql/guide-me.sql.tmpl`), `/api/guide-me` (staff, or `?as=guest`), the coach in the staff header for every role and on the guest's account page, four step files with their `data-guide` anchors, checked by `src/features/guide-me/flows.test.ts`; `docs/guide-me-coverage.md`. |
| Checks | DB suite on a fresh database: 881 assertions, 0 failed; types regenerated; `tsc` and eslint on the changed files clean. |

## 2026-11-25 port, round 3 (investor portal, academy, sweeps)

**Round 3 ported CarmaCars origin/r50-investor-docs `609d10db` (4300, 4301), origin/main `424b8e28` (300 ms), `243ac107` (disabled hints) and `a810549a` (4200: academy jokes), 2026-11-25.** The kit (vendored, `packages/kit/VENDORED_FROM`) now has `investor/` with `sql/investor-portal.sql.tmpl` and its SQL test, the academy joke check in `learn/content.ts`, and `disabledHint` on the `ui/Act.tsx` button.

| Item | Here |
|---|---|
| Investor portal: Documents library and What's new for investors (4300, 4301) | done: migration `0052_investor_portal.sql` (kit `sql/investor-portal.sql.tmpl`), `/investor` (sign-in by a one-time emailed link, dashboard, **Documents**, **Updates**), Admin > **Investors** (documents and people), emails in BOOOK branding (sign-in link, invitation, New document / New version once per version to every active investor), portal notices, PDFs (under 20 MB, read from their bytes) through 5-minute signed links, decks as https links, versions kept, hide and show. What's new for investors from `src/content/deck-updates.json` with the deny list (no sister business, vendor, cost or build talk). The ready documents (`investor-docs/Boook/`) are not committed (the repo is public and there is no safe local seed path): an Admin uploads them in the Documents section after deploy. |
| Monthly check-in visits for long rentals (4000 to 4002) | pending: needs its own pass. The reference build (4000 to 4002) becomes a monthly property check-in on a stay of 28 nights or more (staff book the visit, the guest picks a time, the cleaner checklist and photos as evidence, reminder and follow-up emails), designed per the definition of done. |
| Academy: one joke option per question (4200) | done: every quiz question has one funny wrong option (`joke`, its index; `learn check` refuses a question without one), content migration `0053_learn_content.sql`. |
| Academy: a visual (See it lesson) in every section (4201) | pending: needs screenshots of the live screens (a running build); the scenes already take an image. |
| Admin connector read tools (3870, 3871) | n/a: no Admin connector in this build. |
| Every disabled button has a hint (site-wide) | done: every disabled button in `src` says why (one moment while it works, or what to do first); the kit `Act` button takes `disabledHint`. Left to the helper doing them: the card pages, Report a bug and Guide me. The prize games keep their own state. |
| Every animation at or under 300 ms (site-wide) | done: every UI transition and animation at or under 300 ms, line draws included; ambient loops (spinners, skeleton shimmer, marquees) and the prize games keep their own timing. |
| EJAR photo pipeline (renders, gate, retries) | unchanged (see round 2). |

## 2026-11-24 port, round 2 (the rest of release 50)

**Round 2 ported through CarmaCars origin/main `376600b3` (`424b8e28`: the production card provider is Helcim) and origin/r50-investor-docs `609d10db` (read, not ported yet), 2026-11-24.**

The kit (vendored, `packages/kit/VENDORED_FROM`) now has: Helcim as the only card processor (`cardProvider` never returns Stripe; production unset means helcim, off until its keys exist; no Stripe origin in the CSP or the payment permission), `queueManualPayouts` with `sql/manual-payout.sql.tmpl` (a payout due becomes an Admin To do; marking it done records it sent by hand), `bug-report/` with `sql/bug-report.sql.tmpl` (button, form, page capture, redacted logs, server checks, the Admin inbox, the hub inbox kind `bug_report`, the copy above every pop-up and the left-edge tab under 48rem), `guide-me/` with `sql/guide-me.sql.tmpl` (engine, coach, link, step file check, preference and run tracking for staff and every portal's people), and `photos/` with `sql/photo-render.sql.tmpl` (render chain, gate, three tries, timeouts counted, spend cap, flags; the real photo stays until a render passes).

| Item | Here |
|---|---|
| Helcim everywhere, nothing on Stripe | done (Stripe off): no Stripe hosted page (`lib/payments-local/stripe.ts` removed); stays and tips pay on the test page in tests and by e-Transfer otherwise. Pending: BOOOK's own Helcim card page (stays, the deposit hold, tips) with the Helcim store. |
| Connect payouts become manual e-Transfer Admin To dos | done: owner payouts are e-Transfer Admin To dos (`0049_manual_payouts.sql`, `server/owners.ts`). |
| Report a bug (base feature, above pop-ups, left-edge tab) | n/a this round (not on the list). |
| Guide me (engine, button, preference, runs, step files) | pending: step files and anchors. |
| Photo processing pipeline (renders, gate, retries, flags) | n/a this round. |
| EJAR lister agreement | n/a |
| Monthly check-in visits (r50 4000) | pending: next pass, adapted where this build has the feature. |
| Academy: one joke answer per question, a visual in every section (4201) | pending: next pass, adapted where this build has the feature. |
| Admin connector read tools (comms, recordings, ID checks, invoices with HST, signed photo links, payer matching) | pending: next pass, adapted where this build has the feature. |
| Investor portal: Documents library and What's new for investors (r50-investor-docs 4300, 4301) | pending: the branch was pushed during this round; it needs its own pass (an investor portal where none exists). |
| Gallery counts renders toward the phone gate | pending: next pass, adapted where this build has the feature. |
| Every disabled button has a hint; animations at or under 300 ms (site-wide sweep) | pending: the site-wide sweep (every page) is the next pass; the screens changed here have their hints. |

## 2026-11-24 port (release 50, release 51 booking)

The kit (platform repo `almash-rebuild`, vendored here, patch note in `packages/kit/VENDORED_FROM`) carries the shared parts: `payments/provider.ts` (`cardProvider`, `cardSetupFromEnv`, `offPayments`, `CardsOffError`), `payments/helcim*.ts` (the Helcim adapter, API client, fake, confirm and webhook handlers, HelcimPay.js browser helper; unit tests in `helcim.test.ts`), `payments/etransfer.ts` (the e-Transfer steps), `sql/helcim.sql.tmpl` (the Helcim store, SQL test `08_helcim.sql`), Helcim in `security/csp.ts`, `runPayouts` leaving payouts queued when the processor has no Connect, `ui/BugOverPopup.tsx` with `ui/bug-overlay.ts`, and the approval kinds `reimbursement` (money, decided in the portal) and `booking_request` in `internal/bridge.ts`. The hub's Admin inbox and its morning and end-of-day digests take any approval kind a business sends (`hub.approval.kind`, digests group by kind), and the inbox labels the two new ones.

| Item | Here |
|---|---|
| Card processor seam (Helcim, Stripe, off, fake; e-Transfer when off) | done: `server/stays.ts` on `cardSetupFromEnv`; off opens the offer with the e-Transfer steps (`etransfer_email`, migration `0048_r50_port.sql`). Helcim counts as off: stays pay on Stripe's hosted page and Helcim has none, so a card page of our own is needed first. |
| Field and staff expenses: whose money paid | done: Whose money? on every property expense; own money is owed, Finance gets a To do and pays it back or declines it with the reason (the person is told), nobody decides their own; the hub inbox lists it (`reimbursement`). |
| Photos: one studio look, processed renders on hero and home, no heavy decoding in a request | done: guests see only standardised (or kept-as-is) photos, else one "Photos coming soon" picture (`public/studio/coming-soon.jpg`); the cards, property, home and area pages all read `listing.images`; a take that never finishes is flagged after three tries with a To do; the standard runs in the server job (sharp), never in a request. |
| Sign before transfer, owner documents prefilled | done: approving an owner sends the management agreement for every property at once, filled in from the profile; properties go live only once it is signed; Send reminder on the owner page (Sales, Guest support, Admin). |
| Book instantly or Request to book | done: the request form offers Book instantly or Request to book on instant properties (`booking.book_choice`, `book_choice_note`); staff see Asked to book instantly; stay requests waiting for an answer go to the hub inbox (`booking_request`, answered here). |
| Report a bug clickable above every pop-up | done: the portal frame mounts the kit `BugOverPopup` beside Report a problem; the report page takes the page and the open pop-up. |
| Guide me (r51-guide) | skipped: r51-guide was not ported in this pass. It needs its own release: the coach engine and component go into the kit first, then each business writes step files for its own key workflows and puts the step anchors on its live screens. |

## 2026-11-24 port (hotfix 3420, 3430, R49)

- CSP and Stripe domains: Stripe.js frames on `*.js.stripe.com`, Link on `link.com`, and the Permissions-Policy payment grant, in the vendored kit `security/csp.ts` (kept in step; Boook pays through Stripe's hosted Checkout, which needs no Payment Element frame). A kit patch note is in `packages/kit/VENDORED_FROM`; the same change goes upstream in the platform repo.
- Squish and wrap: Staff home tiles stack under 360px (`src/app/staff/page.tsx`).
- Portal gates before streaming (a `loading.tsx` must not turn a redirect or a 404 into a 200): checked, already in place from the November HTTP status rule (portal layouts gate sign-in above the boundary; no `loading.tsx` above a public page that can 404 or redirect). The investor gate (R49) has no counterpart here.
- Security definer `search_path` ending in `pg_temp`: migration `db/migrations/0046_definer_search_path.sql` and its DB test (`docs/changes/0046_definer_search_path.md`).
- Types: `src/lib/db/types.ts` regenerated from the migrated schema after the new migration (the schema marker is in it); regenerate it with every migration.
- Date fields are native inputs, so the portalled-date-picker and typed-day fixes do not apply.
- Skipped, CarmaCars-only: offers and their hold and pay rules, deposits on cars, fleet and tolls, field jobs, gift cards (3600), the renter e-Transfer wording, RBC specifics, the Cloudflare Worker upload path (BR-3), the connector tools (`stripe_find_payments`, `etransfer_check`) and the CarmaCars notification map (`scripts/notification-map.json`).
- Not ported yet, needs its own release (per-business design: the roles that report and decide, the payable it settles, the screens, emails and notices, the guides): the **Renter sent an e-Transfer / Check e-Transfer** report flow (3610) and the **Finance dashboard with bank import and matching** (3480). The kit's `app.manual_payment_record` (finance and admin limits) and `payment_unlinked_resolve` (linking a processor payment that no reference knows) already exist in every build that has the kit payments template.
