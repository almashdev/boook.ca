# App attestation for the app's public forms

The three public forms (stay request, contact, owner application) skip the web bot check when sent from the app. In its place the phone proves it is the real BOOOK app on a real device.

## How it works

1. The app asks `GET /api/m/v1/attest/challenge?purpose=form|register`: a signed challenge, valid 5 minutes, usable once (its id is kept in `app.attest_seen`). The check is the kit's `@almash/kit/attest`.
2. iPhone: the first time, the app makes an App Attest key and sends its attestation with `POST /attest/register` (the register challenge). The server checks Apple's chain, the app id and the key, and keeps the public key with a counter. Each form then carries an assertion over a new challenge and the SHA-256 of the exact body, in the `x-attest` header; the counter must rise, so a replay is refused.
3. Android: the app asks Play Integrity for a token with the nonce as the request hash. The server asks Google to decode it and checks package, nonce, age (10 minutes), `PLAY_RECOGNIZED` and `MEETS_DEVICE_INTEGRITY`.
4. Only then does `POST /forms/:id` skip Turnstile. Otherwise the app shows: "We could not confirm this is the BOOOK app on your phone. Update BOOOK from the store, then try again."

Setting `app_attest` (Admin settings): `on`, `off` or `auto` (default: on on the live site, off elsewhere). Turning it off falls back to the old behaviour (rate limit only).

## Server environment (never in the repo)

| Variable | Value |
|---|---|
| `ATTEST_SECRET` | 32 or more random characters that sign the challenges (server only) |
| `ATTEST_PLAY_CERTS` | Optional, comma separated: base64url SHA-256 of the Play signing certificate |
| `ATTEST_APPLE_APP_ID` | Team id, a dot, then `ca.boook.app` |
| `ATTEST_APPLE_ROOT_PEM` | Apple App Attestation Root CA (PEM, from Apple's "Validating apps that connect to your server" page); `\n` for line breaks |
| `ATTEST_APPLE_ENV` | `development` for TestFlight debug builds, empty for production |
| `ATTEST_PLAY_PACKAGE` | `ca.boook.app` |
| `ATTEST_PLAY_PROJECT` | Google Cloud project number linked to the Play app (sent to the app) |
| `ATTEST_PLAY_SERVICE_ACCOUNT` | Service account JSON with the Play Integrity API role |

## Owner steps

1. Apple Developer: App ID `ca.boook.app` gets the App Attest capability (the entitlement is already in `apps/boook-native/app.json`).
2. Google Play Console: App integrity, link a Google Cloud project, turn on the Play Integrity API; create a service account, give it access, put its JSON in `ATTEST_PLAY_SERVICE_ACCOUNT`.
3. Set the variables above on the server, then check one form from a TestFlight build and one from an internal Play build.
4. App Attest does not run in the iOS Simulator. Use a real iPhone.

## Package choice and risk

The app uses `@expo/app-integrity` (Expo's own, no dependencies, about 94 kB, loaded only when a form is sent). Expo publishes it from SDK 55; the app is on SDK 54, so a device build must confirm it compiles. If it does not, move the app to SDK 55. The third party `expo-app-integrity` was rejected: it has no assertion call, so counters and replay checks would not work.
