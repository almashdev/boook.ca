# R48 port: where it stands and what is next

A fresh session resumes from branch `almash-rebuild` with this file. Updated at each checkpoint.

## Done (pushed, migrations 0040 to 0043)

1. R4 close (0040): staff assistant (floating, every staff role but crew) and the Google Drive photo import, both behind
   adapters with fakes (`src/integrations/llm`, `src/integrations/drive`). Turnstile site key read when the page loads
   (`/api/site-key`), never at build time. DB test `db/tests/17_r4_close.sql`.
2. Stay set (0041): property charges (smoking, damage, extra cleaning, keys, overstay, unauthorised guests, party) as
   typed, numbered charges with evidence (timeline, cleaner checklist, check-in photos from the turnover before and the
   guest's arrival photos, check-out photos, uploads), the guest's answer, the dispute kit PDF (guest and team copies),
   deposit holds kept up to 30 days and renewed before they lapse, charge shares to owners at each type's split, cleaner
   tips (10/15/20% or custom, split 50/50 with the salesperson, paid with the CAD pay run), listing photo standard (4:3,
   levelled, no location data, original kept). DB test `db/tests/18_stay_set.sql`; test 10 adapted.
3. Every-brand list (0042): notification choices for guests, owners and partners (kind by channel, quiet hours, daily or
   weekly summary, locked kinds), comms fallbacks (failed text notice, stale texts dropped, alerts-stopped notice),
   "We've updated our terms" pop-up for every portal (Admin, Terms updates), data checks with inline fixes, $25 birthday
   credit, social content plan with approval (Staff, Social plan), lead origin on every lead and duplicate merge,
   loading skeletons on every route group, BIMI mark `public/brand/boook-bimi.svg`.
4. Local ledger (0043): `packages/ledger` from Ajar (core and chart rendered, `scripts/ledger-pkg.test.mjs` keeps them
   equal), BOOOK's own posting (stays, charges, refunds, tips, commissions, payouts), Staff, Accounting with CSV and PDF.
5. Native app: Expo app `apps/boook-native` on the mobile API `/api/m/v1` (contract and tests in `src/features/mobile`),
   sign-in by the emailed link; CI types it.

## Verified locally (2026-11-20)

- Migrations 0040 to 0044 apply on a base at 0039; DB tests 10, 17, 18, 19, 20 pass (198 assertions), 01_rls and
  02_security pass on the new schema; types regenerated at 0044; `tsc` clean; eslint clean on changed files; unit 68 of
  68 (incl. the design lint, the mobile contract, the app's API client, the ledger drift test); email, text, learn,
  migration and app checks pass.
- Not run locally (rules): the full DB suite in one run, the production build, smoke, e2e and screenshots. They run in
  the combined CI on the draft pull request almash-rebuild to main.

## Combined CI (draft PR #20, almash-rebuild to main)

- Run 44848715073 stops at gitleaks, before lint, types, DB suite, build and e2e. On a pull request gitleaks scans every
  commit of the branch and finds 7 matches: made-up keys in the vendored kit's tests (`packages/kit/src/payments/adapter.test.ts`,
  `packages/kit/src/auth/totp.test.ts`) and a PEM-parsing line in `src/lib/push/fcm.ts`. None is a real secret (checked).
- Needs a decision (not taken here: it changes the secret scanner): a `.gitleaks.toml` allowlist for those paths, or the
  kit's tests renamed to values the default rules skip. Then re-run the PR checks and read the remaining steps.

## Left for later

- Security audit against `security-checklist-reel.md` (separate pass, Opus). Known items to look at first: `clientIp`
  falls back to X-Forwarded-For (item 11).
- R4 rows that need keys (social posting, ads, video) or are car-only (mark "Does not apply" in BUILD_PLAN).
- Read the combined CI result on the draft PR, fix what it finds, then fill in GO_LIVE's Checks with the numbers.
- e2e and 320/375/768/1280/1440 screenshots of the new screens (charges, tips, notifications, social, accounting, terms pop-up).

## Local database for tests

Cluster in `/var/lib/postgresql/boook-r48`, port 55406 (`pg_ctl -D /var/lib/postgresql/boook-r48/data start` as postgres).
`/home/claude/bin/heavy bash scripts/test-db.sh` runs the whole suite.
