# Store listing for the Boook app

The text lives in `apps/boook/store/ios/en-CA` and `apps/boook/store/android/en-CA` and is checked against the stores' limits by `npm run check:app`. This page is the rest of what the stores ask.

| Item | Value |
|---|---|
| App name | Boook |
| Bundle and package id | `ca.boook.app` |
| Category | Travel |
| Age rating | 4+ (App Store), Everyone (Google Play): no user content shown to others, no purchases of digital goods |
| Price | Free. Stays are real-world services paid on the site's payment page, so store billing does not apply |
| Sign-in | A link sent by email. Reviewers use the demo account below |
| Support, privacy, marketing | `https://boook.ca/contact`, `https://boook.ca/privacy`, `https://boook.ca` |

## Privacy labels (App Store) and data safety (Google Play)

- Collected and linked to the person: name, email, phone (to run their stay), payment history (amounts only; cards stay with the payment provider), photos they add (ID and place photos, from R3).
- Device token for alerts, only after the person allows alerts.
- Not collected: location, contacts, browsing in other apps. No tracking, no advertising identifiers, no third-party analytics.
- Data can be deleted in the app: Your stays, Delete my account.

## Review notes

- The app is the Boook site with native alerts, the camera for photo fields, Face ID or fingerprint lock, links that open in the app and an offline screen.
- Demo account: create a guest with an `example.test` address on the staging site before submitting and paste a fresh sign-in link in the review notes (links work once, for 30 minutes), or give the reviewer the staging inbox.
- Check-in details (address, access code) show only for a signed, paid stay inside the check-in window; the demo stay is set up that way.

## Screenshots (plan)

Phone at 375 wide and one tablet set: places to book, a place with the full price, the offer with sign and pay, the stay with check-in details, alerts on the lock screen. Taken from the staging site inside the app once the first TestFlight build is installed.

## Not yet in the app

Owner pages (R4) and crew pages (R3) reach the app with the site releases that build them; the listing text names only what exists.
