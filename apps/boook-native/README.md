# BOOOK native app (Expo, React Native)

The store app for iOS and Android, bundle and package id `ca.boook.app`. Every screen is native (never a web page inside the app) and talks to the site's mobile API, `/api/m/v1` (contract: `src/features/mobile/contract.ts` in the site). `parity.json` maps every page of the site to its screen; CI fails when one is missing.

| Part | Where |
|---|---|
| Start, safe areas, the lock, links from outside, one error screen per screen, the offline line | `App.tsx` |
| Who is using the app, and the tab bar for that person | `src/nav/person.tsx`, `src/nav/modes.ts`, `src/nav/tabs.tsx` |
| Site address to screen, both ways | `src/nav/routes.ts`, `src/nav/router.ts` |
| Public pages, places, request, offer, payment, agreements | `src/screens/Content`, `src/screens/Flows` |
| Guest, owner, partner and investor pages | `src/screens/Account` |
| Staff pages: the server sends each page as a list of blocks, one screen draws them all | `src/screens/Staff`, `src/server/mobile/staff` in the site |
| Admin pages | `src/screens/Admin` |
| Staff and Admin menu: seven groups, at most seven pages in each, and a find box | `src/screens/Staff/menu.ts` |
| Look: black, gold, sand, square corners, 44 pt targets, light and dark, two columns on wide screens | `src/theme.ts`, `src/ui.tsx` |
| Dates and times as people read them | `src/words.ts` |
| Sign-in tokens in the Keychain or Keystore, Face ID or fingerprint lock | `src/session.ts` |
| Phone alerts | `src/push.ts` |

A tab bar per person: a visitor sees Home, Book, Stays and Account; an owner, a partner, an investor and each staff role see their own. Someone with two roles changes side in Account or Menu.

## Adding a page

1. Add the route to `parity.json` and to `src/nav/routes.ts` (a test fails when a route opens nothing).
2. A staff page is one entry in `src/server/mobile/staff/pages*.ts` plus its role rule in `access.ts`; the app needs no change.
3. Run `node --experimental-strip-types scripts/android-links.mjs`: it writes the addresses Android opens in the app into `app.json`.
4. Look at it: `scripts/preview/README.md`.

## Check

`npm test` (logic, no phone needed), `npm run typecheck`, and the browser preview in `scripts/preview` (every screen, real workflows, every role, store screenshots). Camera, Face ID, alerts, the card sheet and app links work only on a phone: test those on the first test build.

## Build

`npm ci` here, then the workflow `apps-native.yml` (EAS). The owner's steps are in `docs/apps/native-publish.md`; the store texts and pictures are in `store/`, explained in `docs/apps/store-listing.md`.
