# Change record: app attestation for the native app's forms (REQ-094, 2026-12-07)

| Migration | What | Source |
|---|---|---|
| 0076 app attest | `app.attest_nonce` (one-use, 5 minutes, hash only), `app.attest_key` (attested iPhone keys with a counter), setting `app_attest` (on, off, auto), five server-only functions | new, no CarmaCars row |

Server: `src/server/mobile/attest.ts` and `src/server/mobile/attest/*`. App: `apps/boook-native/src/attest.ts`. Owner steps: `docs/apps/attestation.md`.
