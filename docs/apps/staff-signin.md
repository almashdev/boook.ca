# Staff sign-in in the app (REQ-094)

Staff sign in on the site with the Almash hub and the second step (src/app/sso/start, src/app/sso/callback, src/server/session.ts). The app does the same sign-in and keeps a bearer session. Nothing on the site is relaxed.

## The flow

1. The app asks `POST /api/m/v1/staff/auth/start`. The server returns a random `verifier` (kept on the phone, never put in a URL), a `state` and the link to open. The link carries only `sha256(verifier)` (the PKCE challenge).
2. The app opens `https://boook.ca/staff/app-handoff?c=<challenge>&state=<state>` in the phone's browser (`src/app/staff/app-handoff/route.ts`).
3. A person with no site session goes to `/sso/start` and through the hub: state and nonce cookie, hub sign-in, the second step, one-time code exchange, assertion check (signature, audience, age, nonce, jti used once, `aal2`, known role), `staff_sign_in`. This is the unchanged site code. The browser then returns to the handoff page.
4. The signed-in handoff page (cookie session, `aal2` only) mints a one-time code (32 random bytes, only its hash stored, two minutes, once, bound to the challenge, the same `sid`, role, `aal`, `sfa`, `mv` as the cookie session) and redirects to `boook://staff-signin?code=...&state=...`.
5. The app checks `state`, then `POST /staff/auth/redeem {code, verifier}`. The database accepts it only when the code is unused and not expired, `sha256(verifier)` equals the stored challenge, and `app.session_ok(sid, staff)` still holds. It answers one message for every failure. The app stores the 64 hex bearer token in the Keychain/Keystore (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`, its own item, apart from the guest token). Only its hash is in the database (`app.staff_app_session`, migration 0075).

An app that copies the `boook://` link cannot use the code: it has no verifier. A page that opens the app with a code of its own fails the `state` check.

## What is the same as the site

- Every read and write goes through `app.door(staff, aal, call, name, p)`. The person comes from the session, never from a body. The database checks role, second step and rule and audits writes (`via: 'app'`).
- `session_ok` (active person, session not revoked) on every request.
- The hub is asked every 5 minutes (`standing`, `applyCheck`, kit sso, the same as src/proxy.ts). A role change from the hub replaces the role (mapped with `ROLE_MAP`); an inactive answer ends the app session; a silent hub gives 30 minutes of grace, then the session ends.
- 12 hour lifetime, like the cookie. Sign-out deletes the app session only (the browser session has its own sign-out).
- Role lists for every page and action (src/server/mobile/staff/access.ts, actions.ts) copy the site's menu and redirects. The database door refuses again.
- Rate limits per route (src/features/mobile/routes/staff.ts); bearer only, cookies are never read on `/api/m/v1`.

## What is stricter in the app

Money writes (refunds, payments, deposit release, charge capture, commissions, payroll, payouts, statements, ledger) need the second step within 15 minutes (`moneyAllowed`) and are refused while the hub is silent. The site's pages do not check this (they only need `aal2`). When refused, the app shows "Confirm your second step" and sends the person through the hub again (`fresh=1`). If you want the app to match the site exactly, remove `money: true` from the list in actions.ts.

## Decisions for the owner

1. Hub: does the hub ask for the second step again on `fresh=1`? The assertion's `sfa` is the time of the last second step. If the hub keeps its own session warm and reuses `sfa`, step-up cannot succeed and money actions in the app fail after 15 minutes. A hub option (max age on `/sso/authorize`, as OIDC `max_age`) fixes it. Until then, either accept that, or drop `money: true`.
2. Apple review: reviewers cannot pass hub SSO and a second step. Options: a demo staff account on the hub with a fixed, documented second-step device for Apple only (review notes carry the steps); or hide staff sign-in from the store build and tell review it is for staff only (guideline 5.1.1 allows staff-only sign-in when it is stated in the notes). A demo account that is real staff is a risk: give it a role with test data only. This needs a person on the hub side; the app cannot decide it.
3. Dependencies the app build needs: `expo-image-picker` (staff photos for turnovers, check-ins, property review, with a camera text in app.json). Without it the photo buttons say so in words and everything else works.
4. Android app links: `/staff/app-handoff` must be excluded from the intent filter in app.json (the iOS file is already excluded by `excludePaths` in src/lib/native/shell.ts).
5. Contract: the step-up refusal is `code: 'refused'` plus `step_up: true`. A `step_up` code in `MobileAnswer` would be cleaner (shared file, yours).
