# R2a: iOS and Android apps, prepared

Built and checked locally on 2026-11-13. Not deployed, and no store build has been made: that needs the developer accounts (OWNER_STEPS.md, "Apps").

## What shipped

| Area | What |
|---|---|
| The app | `apps/boook/`: a Capacitor shell built from the shared Almash store app, in Boook's branding. App name Boook, id `ca.boook.app`, opens `https://boook.ca/app`, so every site release reaches the app at once. Bundled offline screen with Try again. |
| Inside the app | The site marks itself before the first paint (`data-shell="app"`): footer link lists, the WhatsApp bubble and the prize game are hidden. Links from emails open their page in the app; a tapped alert opens its page; a bar shows when the phone is offline; an alert that arrives while the app is open shows as a banner. |
| App lock | Face ID, Touch ID or fingerprint, switched on from Your stays. Asked when the app opens and after 5 minutes away; the screen is veiled in the app switcher, so check-in details never show there. |
| Camera | Photo fields open the phone's camera and return the photo to the same field (used from R3 for guest ID and crew photos). |
| Phone alerts | Devices register only from the app with someone signed in. Offer ready, stay confirmed, check-in details and check-out today queue one alert per moment, sent through Firebase by the tick. Off until the Firebase service account is in the server env. Android channel "Boook alerts". |
| Links | `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` answer 404 until the Apple team id and the Android certificate fingerprint are set. |
| Start page | `/app` sends staff to the portal, a guest to their stays and anyone else to the places to book. |
| Delete my account | Already in the guest account (R2); it also forgets the person's phones. |
| Store listings | `apps/boook/store/{ios,android}/en-CA` in Boook's voice, naming only what exists; `docs/apps/store-listing.md` (privacy labels, review notes, screenshot plan); `docs/apps/publish.md` (owner steps). |
| Builds | `.github/workflows/apps.yml`, run by hand only: Android bundle to Internal testing, iPhone to TestFlight. A platform with missing secrets is skipped. |
| Checks | `npm run check:app`: config, offline screen, the plugins the site calls, icon and splash sizes, listing limits, no other brand's name, no key or Firebase file in the folder. It is part of `npm run check`. |
| Places (kit 0.1.3) | Cities are the province's official list of 444 Ontario municipalities. A place page is indexed only when its city has a population and coordinates from a named source (Admin, SEO, City facts). Hand-made neighbourhood coordinates are marked not verified and show no distance. |

## Acceptance

1. `check-app` passes and no key, keystore or Firebase file is in the repo: done.
2. to 4. TestFlight and Internal testing builds, a tapped alert, a link opening the app, app lock on a real phone: need the developer accounts and a phone; the code paths are covered by unit tests (shell detection, link safety, camera modes, lock timing) and the smoke run (shell mark, `/app`, device registration rules, app link files).
5. Listing drafts pass the limits and name no other brand: done.

## Checked locally (all pass)

Text check (now `scripts/check-text.sh`: this repo's own files incl. scripts, tests and workflows; the vendored kit is checked in the platform repo), migration guard (23 files), lint, typecheck, unit tests (25), email check, app check, database suite (327 assertions), generated types, `next build`, smoke run.

## Defaults used

- The app icon is a plain letter B over a gold bar on black. No designed mark exists in the repo.
- Owner and crew pages are not named as built in the store text; they reach the app with R3 and R4.
- `apps/boook` has no lock file yet (no network install here); the workflow uses `npm install`. Commit the lock file after the first install.
