> **Claude Code project: start by reading docs/handoff/START_HERE.md and do everything in it. The owner may say only "go".**

# Boook (boook.ca)

A property rental site. Guests find a property, request dates, get an offer, sign and pay; property owners have their properties managed and paid out; crews turn properties over between stays.

This file is read at the start of every Claude Code session in this repo. Follow it as written. Output is final, not a brainstorm: no filler, no re-explaining basics. If something here or in the code is wrong, say so, fix it and carry on.

## How to work

1. Answer first, then next steps, then how it was checked, then edge cases only.
2. Batch requests. Queue every new request into the next release. Do not start a new agent or a new deploy per message. When a release ships, move straight on to the next one in `docs/handoff/BUILD_PLAN.md` without waiting to be asked.
3. One combined CI run per release. Helpers do not run CI themselves. Full checks (types, lint, unit tests, DB tests, e2e, copy check, SEO audit, schema marker, contract test) run before every deploy, and a deploy happens only when they pass. Speed never costs quality: no broken features, no broken builds.
4. At most 3 helper agents at once. Each gets a tight brief (goal, files, done-when) and reports back in about 15 lines with no repeats.
5. Use the cheaper model for routine work (merges, test fixes, guides, small bugs). Use the top model only for design-heavy or tricky work (money, security, the database rules, page design).
6. Screenshots only when a page's look changed.
7. Keep status updates short. Find and fix problems (broken data, bugs, dead links) yourself and report them; do not leave them for the owner to spot.
8. If work needs the owner's laptop or browser turned on, say so at once. For accounts and setup, do everything possible (see `docs/handoff/SETUP.md`) and tell the owner only when a button must be clicked by him.
9. Use the platform's own API or connector for site operations instead of clicking through a browser. If the API cannot do something, extend it.
10. Fresh session per release, seeded from `docs/KNOWLEDGE_BASE.md`. Update that doc at the end of each release (what shipped, what is next, open owner steps).
11. Fixes to the live site ship as hotfixes on the live branch, deployed as soon as the full checks pass; never under a new release name or number (owner, Nov 28: "Don't name it R52. Just do hot fixes and deploy them ASAP."). While a release has not gone live, new requests join it.

## Stack

- Next.js (App Router, TypeScript, `output: 'standalone'`) in one Docker container on the Almash server (slug `boook`, database code `boook`, network 172.30.7.0/24), behind Caddy, with Cloudflare's free proxy in front.
- Postgres with a slim Supabase set: auth, rest, storage. No Kong, no Studio, no Edge Functions runtime: anything CarmaCars runs as an Edge Function runs here in the minute tick (`/api/tick`).
- Email: Amazon SES only. Texts and calls: the shared Quo line through the hub gateway. Payments: Stripe, one account for this business, restricted keys.
- Files: Supabase Storage on disk, served through the app after a permission check.
- Node 22. No package without a size check. Heavy libraries by dynamic `import()`.

## Repo layout

```
src/app/(site)/        public pages            src/app/admin/          Admin portal
src/app/staff/         one staff portal         src/app/account/        customer portal(s)
src/app/api/           routes, webhooks, tick   src/app/internal/v1/   hub contract
src/features/<area>/   UI + logic per area      src/server/             server-only modules, actions in src/server/actions/
src/integrations/<x>/  adapter, real, fake      src/lib/                db/repo.ts (only driver import), schema-marker.ts, site-seo.ts
db/migrations/NNNN_lower_snake.sql              db/tests/*.sql
emails/                catalogue.json, src/, build.mjs, check.mjs
tests/e2e/, tests/lint/                         infra/site.caddy, infra/compose.yml
docs/KNOWLEDGE_BASE.md, docs/changes/, docs/releases/, docs/handoff/ (BUILD_PLAN, SETUP, OPEN_QUESTIONS)
.github/workflows/ci.yml                        from the kit's src/ci/ci.yml
```

CarmaCars to here: `web/src/app` to `src/app`, `web/src/features` to `src/features`, `web/src/server` to `src/server`, `web/src/integrations` to `src/integrations`, `web/src/lib` to `src/lib` (or the kit), `supabase/migrations` to `db/migrations` (renumbered), `supabase/tests` to `db/tests`, `supabase/functions/*` to tick jobs in `src/server/jobs/`, `web/tests` to `tests`, `emails` to `emails`.

## Copy from CarmaCars first

The CarmaCars repo is attached READ-ONLY. Never edit, commit, push or open a pull request there.

1. Find the feature's row in the Almash repo's `docs/spec/carmacars-inventory.md` (BUILD_PLAN.md names every row and its release).
2. Open every file and migration the row cites in the attached CarmaCars repo, plus their tests (`supabase/tests`, `web/tests/e2e`) and the emails it sends (`emails/catalogue.json` codes).
3. Port: copy the code into the matching path here. Migrations are re-written as new numbered migrations here, with a header line `-- ported from carmacars <file>`; never reuse CarmaCars numbers.
4. Adapt: this business's nouns (no car, vehicle, renter, fleet, VIN, plate wording left), its roles, its settings, the kit in place of CarmaCars helpers the kit already has, the shared line and hub SSO in place of CarmaCars's own.
5. Port the tests with the code and make them pass. Then grep the ported files for `carmacars`, `CarmaCars`, car words, CarmaCars URLs, phone numbers and emails: none may remain.

Only write new code when no row covers the feature, and say so in the change record.

## Source of truth

- GitHub is the source of truth for the code and the database. Nothing lives only on a server or in a dashboard.
- Database changes are numbered migrations in `db/migrations/` named `NNNN_lower_snake.sql` (four digits). Once on `main` a migration is never edited, renamed or removed; a fix is a new migration. `npx almash-check-migrations` enforces it.
- Schema marker: every migration ends with `update app.schema_marker set version = NNNN, applied_at = now();`. `src/lib/schema-marker.ts` exports `SCHEMA_MARKER = 'NNNN'` (a unit test fails until it equals the highest file number). Every response carries `x-almash-schema: NNNN`; `GET /api/health` returns `{ok, biz, version, schema, db_schema}`. `schema < db_schema` means "site older than database"; `schema > db_schema` fails the deploy.
- Changing an existing function: start the migration with the kit's `patch-fn.sql.tmpl` and call `pg_temp.patch_fn('app.fn(args)'::regprocedure, 'old text', 'new text')`; it stops when the old text is not found, so a change another migration made is noticed. A replacement function copies grants with `pg_temp.copy_grants`.
- Generated types (`npm run db:types`, `src/lib/db/types.ts`) are never edited by hand; CI regenerates them and fails on a diff.
- Drift check on deploy: the live schema must equal the schema built from the migrations. Nobody changes a live database by hand.
- One change record per migration in `docs/changes/`, and release notes in `docs/releases/`.
- Settings (prices, fees, limits, wording an Admin may change) live in a settings table, never as constants in code.
- No dead code. One implementation per rule: search before writing a helper.

## Security

- Row-level security on every table in `public` and `app`. A new table gets an admin policy only and nothing for `anon` or `PUBLIC`; no write policy that is a plain `true`. `db/tests/01_rls.sql` enforces it.
- Every `SECURITY DEFINER` function sets `search_path`; execute is revoked from `public, anon, authenticated` and granted to `service_role` only, unless it is a deliberate visitor function (then it calls the rate check). The callable list is pinned by `db/tests/02_security.sql`, so adding one is a visible decision.
- Staff reads and writes from the server go through `app.door(p_staff, p_aal, p_call, p_name, p)` with an asserted allow-list.
- Business rules and role checks live in the database; the UI only mirrors them. Every rule has a DB test.
- Roles: admin, sales, guest_support, operations, finance (staff, from the hub); property_owner and guest (customer accounts). Browser roles never delete; the server validates and writes. Suspending a person ends access at once.
- Staff sign in through the Almash hub (single sign-on) and must use two-step sign-in (2FA). Customers sign in on this site's own Auth (spec D5).
- Audit log for every sensitive change, with a per-person activity view.
- Rate limits on every visitor-callable write (`app.rate_check`). Turnstile on public forms. Bot shield and crawl scope in `middleware.ts`.
- Nonce CSP, HSTS, frame-ancestors none, cross-site write guard (`kit/security`).
- Secrets stay on the server (`server-only`). Only `NEXT_PUBLIC_*` values reach the browser, and none of them is a secret.
- Webhooks verify the provider's signature on the raw body and fail closed.
- Uploads: size cap, file type read from the bytes, storage key built by the server.
- Public repo hygiene: treat this repo as public. No secrets, keys, passwords, real names, real phone numbers, real emails, customer data or account numbers in code, tests, fixtures, docs, commit messages, logs, URLs or screenshots. Logs carry ids, not emails or phone numbers. gitleaks runs in CI.
- Test data uses `example.test` addresses, `+1 555 01xx` style fake numbers and made-up names.
- `npm audit --omit=dev` shows no high or critical finding at release time.
- Exact property address and access codes are shown only to a guest with a paid, signed stay, inside the check-in window set in settings.

## SEO must-haves (kit `seo` checklist, every release)

- City pages, area pages, property-type pages (`<type>-rental/<city>`), one page per property; Organization, WebSite, LodgingBusiness or Product with offers, FAQ, Breadcrumb JSON-LD; review markup only with real reviews.
- Every indexable page: unique title 20 to 60 characters, description 70 to 160, canonical on its own https origin with no query and no trailing slash, exactly one `<h1>`, headings in order, alt text on every image.
- Organization and WebSite JSON-LD on every page; Breadcrumb on every inner page; the page's own type where it is one. Ratings only with real reviews.
- Open Graph and Twitter tags with a working `/og` share image.
- `robots.txt` closes sign-in, portals, `/api`, `/internal`; lists the sitemap. Staging is closed.
- Sitemap: only indexable, canonical, 200 pages; under 50,000 URLs a file; honest lastmod.
- Private pages `noindex` with no canonical; no indexable page carries noindex. A missing URL answers a real 404 and a redirect a real 307/308: no segment `loading.tsx` above a page that can 404 or redirect (docs/almash-port/design-rules-reels.md, HTTP status).
- Every page linked from another and within three clicks of home. Descriptive link text.
- Copy passes copy-lint. `llms.txt` served. Search Console connected, sitemap submitted, IndexNow on changes. The `seo` CI job is required.

## The shared phone line (inventory section 10b)

- One Quo number serves every Almash business except CarmaCars. Calls ring everyone. Staff greet with their own name only, never a business name.
- The caller is matched by which business database the number exists in. This repo answers `GET /internal/v1/customers/lookup?phone=<E.164>` fast (one indexed query) with the customer's open items, balance and flags; the hub does the cross-business match. Found here only: the call is tagged Boook. Found in several: staff pick. Found nowhere: untagged until staff tap a business when they make a lead.
- One thread per number. Texts are signed with the staff member's name, no business name. Missed-call text once a day per number, quiet hours kept.
- STOP opts the number out of marketing texts from EVERY business; transactional texts about an open booking still go.
- Texts go out only through `POST hub/internal/v1/comms/text` (kit `comms`). This repo holds no Quo key. The site's Call and Text buttons use `from=` the shared number.
- Call lanes here: Operations takes calls and texts about stays in progress and the next 24 hours (check-in, access, cleaning, issues); Guest support keeps requests, offers, changes and cancellations.
- Call helper scripts for the Boook tab: Situations: availability and price, stay request follow-up, check-in help, during the stay issue, check-out and deposit, owner enquiry. FAQ answers read check-in times, deposit and cancellation rules from settings tokens. Greetings never name the business. Policy numbers are settings tokens, never typed.
- No "this call may be recorded" notice (calls run through Quo).
- The CarmaCars code that assumes a dedicated number must change when ported: `site_settings.phone` as "our number", the missed-call template naming the brand, `quo-links.ts` `from=`, Twilio caller ID, seeded greetings with the brand name, STOP as single-brand consent, the hard-replaced phone in guides (mig `1851`), contacts sync naming, renter-only matching order, the single booking card in the pop-up.

## How to use @almash/kit

- Dependency: `"@almash/kit": "git+https://github.com/almashdev/almash.git#kit-vX.Y.Z"` (installed into node_modules, never copied into this repo), pinned to a tag. Import from module paths only (`@almash/kit/sso`, `/internal`, `/security`, `/db`, `/email`, `/comms`, `/payments`, `/storage`, `/track`, `/live`, `/alerts`, `/sort`, `/seo`, `/guides`, `/forms`, `/time`, `/platform`, `/lint`, `/ui`, `/ui/tokens.css`, `/ui/ui-kit.css`, `/sql/*`, `/ci/*`). No root barrel import.
- Build a feature once and reuse it everywhere (owner, Dec 6: "Don't rebuild a feature everywhere it has to be used."). A feature two or more Almash businesses need lives in the kit (almashdev/almash packages/kit) and this repo only configures it (words, colours, settings, data). Never copy kit files or another brand's feature into this repo; change the kit, publish it with that repo's `scripts/kit-release.sh` (tag kit-vX.Y.Z) and bump the version here (almash REQ-078).
- First migrations, in this order, copied from the kit's `src/sql/*.tmpl` with the placeholders filled: `platform`, `door`, `signals`, `alerts`, `telephony`, then `gsc`, then this business's own tables.
- Each kit module's README lists what to wire. Read it before porting the matching CarmaCars code: when the kit already does it, use the kit and port only what is missing.
- Never fork kit code into this repo. If the kit lacks something two businesses need, port it here under `src/lib/<module>-local/`, list it in the Almash repo's `docs/handoff/SHARED_TODO.md`, and switch to the kit when a kit tag ships it.
- CLI in CI: `almash-check-text`, `almash-check-migrations`, `almash-seo-audit`, `almash-contract-test`.

## Speed budgets

- Public pages: LCP under 2.5 s on a mid phone, no layout shift, images resized on upload and served responsive.
- Lists read in one query (no N+1). Pages that need several reads run them in parallel. Every join foreign key has an index.
- Public reads are cached with a last-good copy. Lighthouse runs in CI. Pages stay readable and fast at 375px wide.

## Testing and CI

- `.github/workflows/ci.yml` from the kit: check job (text check, gitleaks, lint, types, migration guard, unit, DB suite, generated types, build, smoke + contract test, SEO audit, e2e at 375 and 1440 with axe, `npm audit`) then deploy only after the check passes, with a post-deploy live check that fails the deploy on 5xx or a broken sign-in.
- One combined CI run per release. No scheduled workflows (health runs on the server).
- Flaky is failure. No focused tests. Crawl as every role before a release.

## Look and copy

- Plain words. Short sentences. Positive wording. No long dashes (em or en) anywhere in copy, docs or SQL; use a comma, a colon or a full stop. `almash-check-text` enforces it.
- One shared UI kit and tokens file for the public site and every portal (`@almash/kit/ui` tokens.css, brand by CSS variables). No one-off button styles.
- Forms that cannot send list what is missing beside the send button and keep what was typed. Database refusals are shown in plain words.
- New lists sort newest first. Lists and detail pages update live without a reload.

## Staff portals

- Every Admin portal upgrade is also applied to each staff role's portal it is relevant to (for example visitors and the live map for Sales). Say which roles got it.
- Site-wide fixes are checked on every page and every role, not a sample (the crawl-as-every-role test).

## The Almash hub contract

This business is one of several under Almash. It must:

1. Expose the internal API v1 (`/internal/v1/*`, spec section 7) with `kit/internal` `createHandler`: health with the schema marker, meta, changes, todos, alerts, activity, leads, orders (kind `booking`), money, customers, customers lookup (by id, email and E.164 phone, used by the shared phone line), staff, staff sync and revoke, and actions. `npx almash-contract-test` passes with zero failures in CI.
2. Accept staff sign-in only through the hub SSO (`kit/sso`, routes `/sso/start`, `/sso/callback`, `/sso/logout`). Role map: hub `admin` to `admin`; hub `sales` to `sales`; hub `service` to `guest_support`; hub `field` to `operations`; hub `finance` to `finance`. Money actions call the step-up check.
3. Record marketing consent for Boook only. One business's consent never covers another. Every marketing email and text has a one-click unsubscribe; transactional messages are kept separate.
4. Keep its own database. Other businesses never read it; the hub goes through the internal API only.
5. Keep working when the hub is down: customers unaffected, staff sessions in their grace period, break-glass `app.local_admin` for the owner.

## Other businesses

Do not put plans, numbers or details of other Almash businesses in this repo's docs or commits. The only cross-business surfaces are the hub contract and the shared phone line above. CarmaCars is a code source only: no CarmaCars names, data, prices or wording in this repo.

## Email branding (owner rule)

Every email this business sends, transactional, marketing, staff, owner, supplier, hiring, is written and designed in **this business's own brand**: its name, logo, colours, fonts, tone of voice, sender name and address (on its own domain), signature and footer (legal line, address, unsubscribe). Never send as another Almash brand, never as CarmaCars, never unbranded. Build one brand theme for the email templates in R1 (copy CarmaCars' email layout and catalogue from `emails/` and `web/src/emails`, then re-skin) and use it for every email in every later release. Acceptance: every template renders with this brand's theme in the email preview test; no other brand's name or colours appear.

## Careers page (owner rule)

This business's /careers page **syncs from the central hub**: it shows only this business's open roles (read from the hub's public role feed), in this business's branding, and every Apply button opens the central Almash application with the role pre-selected. Don't build applicant tables, interviews or a hiring pipeline here; all of it lives in the hub, and every role also appears on almash.ca/careers. Shared roles (Executive Assistant / Customer Service / Operations, Sales) are Almash's and are listed centrally.

## Existing site (build on it)

The current Boook site is described file by file in `docs/handoff/EXISTING.md` (copied from the Almash repo with this pack). Build on it: its pages, URLs, copy, prices and look are imported first and kept; every BUILD_PLAN row says "Exists, keep", "Exists, upgrade (what)", "Copy from CarmaCars" or "New". Never drop an existing page, form, URL, price or piece of content without a BUILD_PLAN row that says why, and fix the security problems EXISTING.md lists before anything else.

## Apps (owner rule)

Owner decision 2026-11-13: Boook gets real iOS and Android apps, not only a website.

- Built by copying CarmaCars' store app: the Capacitor shell (`apps/carmacars/`), the native camera and push bridge (`web/src/lib/native/`, `web/src/features/app-shell/`, `web/src/server/app-shell.ts`, `l/push/fcm.ts`), the store listings (`apps/carmacars/store/`, `docs/apps/store-listing.md`), the build workflow (`.github/workflows/apps.yml`), the owner steps (`docs/apps/publish.md`) and mig `0390_native_apps` / `0391_native_apps_guides`. Inventory rows: Store app (Capacitor) (27), Native app links (6), Web push + native push (9), Account deletion (5).
- One app for guests, property and vehicle owners, and crews (Apple guideline 4.3 refuses near-identical wrapper apps). Folder `apps/boook/`, bundle and package id `ca.boook.app`, app name `Boook`. The shell opens `https://boook.ca/app`, so each site release reaches the app at once.
- Boook's branding everywhere: icons, splash, colours, store listing copy in its voice, alert channel name. No CarmaCars or other brand marks.
- Deep links and universal links for `boook.ca` pages; push notifications through Firebase Cloud Messaging (APNs on iPhone) for the moments listed in BUILD_PLAN R2a; native camera for photo fields.
- Ships in BUILD_PLAN release R2a, right after R2 (the first release with customer accounts).
- Store developer accounts: Almash Corp's Apple Developer Program and Google Play Console organisation accounts by default (OPEN_QUESTIONS). Keys, keystores and Firebase files never enter the repo: GitHub secrets and the server env only.
- Every later release that changes a page the app shows is checked inside the app shell too (`data-shell="app"` e2e at 375).

## Check every build before it is done (REQ-133)

This is how you confirm that what you built is right, for everything you build. It works with the definition of done in docs/, not instead of it.

1. **Compare.** Put the result next to the request and a real example: our design, the existing feature, or a product that does it well.
2. **Try it as the person who uses it**, on a local or test copy first. Never try it with real money, real customers or real messages, there or on the live site.
   - Screen: render it at 375 and 1440 px and click through it.
   - Feature: walk the whole path for every role it touches, including empty, wrong input and not allowed.
   - Money: work an example by hand first, then match the code to it, including zero, partial, refund, repeated press and rounding.
   - Email, text or notice: render it and read it as the recipient: every name, figure, date and link.
   - Bug fix: see the bug first, then see that it is gone, and look for the same cause elsewhere.
   - Job or agent: run it once and read what it wrote; run it again to see that nothing happens twice.
   - Picture, video, game or deck: look at it, and check consecutive frames for flicker.
3. **Fresh review, once, before it merges.** A separate reviewer on a cheaper model gets only the request, the diff and, for anything seen, the rendered pictures, and criticizes it as an expert in that work would. Required for money, security, migrations, more than a few files, and new pages, features, emails or visual pieces. A small fix outside those (one or two files): re-read your own diff against the request and run its one test.
4. **Fix and check again**, then report what is still weak and what you could not check. "Done" still means checked on the live site and app.

Size the effort to the job: a small fix takes minutes, not an hour. This changes how you check, never what you build.
