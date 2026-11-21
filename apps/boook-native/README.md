# BOOOK native app (Expo, React Native)

The store app for iOS and Android, bundle and package id `ca.boook.app`, published under Almash Corp's own developer
accounts. Real native screens (not a web wrapper) that talk to the site's mobile API, `/api/m/v1` (contract:
`src/features/mobile/contract.ts` in the site). It replaces the Capacitor shell in `apps/boook` for the stores; that shell
stays only until the first Expo build is approved.

| Native part | Where |
|---|---|
| Places and one place (ask to book opens the site's request, offer and payment pages) | `src/screens/Places.tsx`, `Place.tsx` |
| My stays and one stay: check-in details when open, charges after the stay with the answer form, the tip | `Stays.tsx`, `Stay.tsx` |
| Updates, newest first | `Updates.tsx` |
| Notification choices per kind and channel (locked kinds stay on), phone alerts, Face ID or fingerprint unlock, account deletion, sign out, the staff portal | `Settings.tsx`, `src/push.ts`, `src/session.ts` |
| Sign-in by the emailed link (a universal link on `boook.ca/account-link/...` opens the app) | `SignIn.tsx`, `App.tsx`, `app.json` |
| Universal links and app links for `boook.ca` (emails and texts open the right screen) | `App.tsx`, `app.json` |
| Token in the Keychain or Keystore only, this device only | `src/session.ts` |
| Design kit: BOOOK tokens, press squash, busy and success states, skeletons, staggered rows, reduced motion respected, 44 pt targets, inputs at 16 | `src/theme.ts`, `src/ui.tsx` |

Not in version 1: taking arrival photos in the app (the camera permission is left out until it is; the stay page on the
site takes them), paying in the app (payments open on the site's checkout).

## Build

`npm ci` here, then `npx expo prebuild` and `eas build --profile production` (EAS needs the Expo account and the store
keys: `docs/handoff/OWNER_STEPS.md`). `npm test` runs the API client tests without installing anything; the site's
`npm run test:unit` runs them too.
