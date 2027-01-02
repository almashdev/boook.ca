# Store listing for the BOOOK app

The pack is in `apps/boook-native/store` and is checked by `node node_modules/@almash/kit/bin/native-store-check.mjs`: the texts for each store, the icons, the review notes, `privacy.json`, `screenshots.json` and the pictures. This page is the rest of what the stores ask. `apps/boook/store` belongs to the old shell and is not used.

| Item | Value |
|---|---|
| App name | BOOOK |
| Bundle and package id | `ca.boook.app` |
| Category | Travel. Second category on the App Store: Lifestyle |
| Seller | The company that holds the store account (not decided in the accounts yet) |
| Ads | None |
| Encryption export | Standard HTTPS only: `usesNonExemptEncryption` is false in `app.json` |
| Account deletion | In the app: Account, Your profile. On the web (for Google Play): `https://boook.ca/account`, after sign-in |
| Price | Free. Stays are real-world services paid by card, so store billing does not apply |
| Sign-in | A link sent by email. The accounts for the review are made before each submission (below) |
| Support, privacy, marketing | `https://boook.ca/contact`, `https://boook.ca/privacy`, `https://boook.ca` |
| Devices | iPhone and iPad, upright and sideways, split view; Android phones, tablets and foldables |

## Age rating answers

The prize games (Account, Prize game) need one yes: **contests**. Say no to **simulated gambling** and to gambling with real money: the app leaves out blackjack, slots and the wheel, which only the website shows (`appGames` in `src/features/games/rules.ts`; Google Play takes no casino-style game that gives prizes). A game is free, nothing is staked or bought, every play wins a discount code, and nothing pays cash. Each store works out the rating from these answers; check it before sending the build. The conditions under each game say that BOOOK runs it and that Apple and Google are not sponsors.

For the rest: no violence, no sexual content, no drugs, no medical content, no open web browser inside the app. People can write: yes. A guest who finished a stay can post a review, shown with a first name and one letter, and people can post their own listing; staff can hide either. Chat and messages go only to our team, and the first chat answers may come from an AI helper.

## Ranking choices

The name and subtitle carry what people in Canada type for this: stays, boat rentals, cottages, jet skis, chauffeurs. The keywords add other words for the same search (cabin, vacation, short term, monthly, Toronto, Muskoka, limo, pontoon, kayak, car) without repeating the name or subtitle. No place in the results is promised.

## Permissions

| Permission | When it is asked | Words shown (from `app.json`) |
|---|---|---|
| Camera | A person takes a photo | BOOOK uses the camera to take photos for your stay, property or turnover. |
| Photo library | A person picks a photo | BOOOK reads photos you choose to attach to a stay, property or issue. |
| Microphone | A signed-in person presses Speak or Fill by voice | BOOOK uses the microphone when you press Speak or Fill by voice, to turn your words into text. |
| Face ID | The person turns the app lock on | BOOOK uses Face ID to unlock your account on this phone. |
| Notifications | The person turns alerts on | The phone's own words |

## Privacy answers (App Store privacy, Google Play data safety)

The rows are in `apps/boook-native/store/privacy.json`, each with why it is collected, and `ios.privacyManifests` in `app.json` says the same; change both together. Checked against the code on 2027-01-02. No data is sold or used for tracking; everything travels over HTTPS.

- Linked to the person: name, email, phone, owners' property address, card brand and last four digits, owners' bank account, purchases, photos (including photo ID), chat and problem reports, reviews, listings and signature, account id, device id, product interaction, date of birth.
- Not linked: voice clips and crash data.
- Marketing purpose, as well as running the app: name, email, phone, device id and product interaction, because a form left unsent or a listing read for a long while can be followed up, and the number given for more photos can be called or texted (REQ-123). Offers by email or text go only after a yes.
- Shared with processors: the payment provider, email and text delivery, Google Firebase (alerts), Cloudflare (speech to text) and the AI provider that gives first answers in the chat.
- Not collected: location, contacts, health, browsing history, search history, advertising id.

Photo ID photos are deleted after the stay (setting `guest_id_purge_days`).

## Accounts for the review

Make two accounts on the site used for the review, never with real people: a guest with one signed, paid stay that is inside the check-in window, and an owner with one property and one sent statement. Use a mailbox made for the review and put its address and sign-in in the stores' own sign-in fields. Staff sign-in needs the hub and a second step: see decision 2 in `staff-signin.md`.

## Screenshots

`npm run preview:shots` in `apps/boook-native` captures the app's own screens with made up test data and public domain photos from `public/examples` into `/tmp/boook-captures`. Then, from the repo root, `node node_modules/@almash/kit/bin/native-store-frame.mjs /tmp/boook-captures` puts each one under its caption at the store sizes (in kit 0.127.1 and later): iPhone 6.9 inch (1320 x 2868), iPad 13 inch (2064 x 2752), iPhone Duo folded (1398 x 2034) and open (2853 x 2007), Android phone (1080 x 1920) and Android tablet (1600 x 2560). Take them again on a phone from the first test build with a real place and its real photos before the listing goes public. At least one stay that BOOOK looks after must be live by then, so that what the pictures show can be found in the app.
