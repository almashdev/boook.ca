# Store listing for the BOOOK app

The pack is in `apps/boook-native/store` and is checked by `node node_modules/@almash/kit/bin/native-store-check.mjs`: the texts for each store, the icons, the review notes, `screenshots.json` and the pictures. This page is the rest of what the stores ask. `apps/boook/store` belongs to the old shell and is not used.

| Item | Value |
|---|---|
| App name | BOOOK |
| Bundle and package id | `ca.boook.app` |
| Category | Travel. Second category on the App Store: Lifestyle |
| Price | Free. Stays are real-world services paid by card, so store billing does not apply |
| Sign-in | A link sent by email. The accounts for the review are made before each submission (below) |
| Support, privacy, marketing | `https://boook.ca/contact`, `https://boook.ca/privacy`, `https://boook.ca` |
| Devices | iPhone and iPad, upright and sideways, split view; Android phones, tablets and foldables |

## Age rating answers

The prize games (Account, Prize game) need one yes: **contests**. Say no to **simulated gambling** and to gambling with real money: the app leaves out blackjack, slots and the wheel, which only the website shows (`appGames` in `src/features/games/rules.ts`; Google Play takes no casino-style game that gives prizes). A game is free, nothing is staked or bought, every play wins a discount code, and nothing pays cash. Each store works out the rating from these answers; check it before sending the build. The conditions under each game say that BOOOK runs it and that Apple and Google are not sponsors.

For the rest: no violence, no sexual content, no drugs, no medical content, no open web browser inside the app. People can write: yes, a guest who finished a stay can post a review, shown with a first name and one letter, and staff can hide it; messages go only to our team.

## Privacy answers (App Store privacy, Google Play data safety)

Checked against the code on 2026-12-24. Everything travels over HTTPS, and an account can be deleted in the app (Account, Your profile). No data is sold or used for tracking or advertising.

| Data | Collected | Linked to the person | Why | Where in the code |
|---|---|---|---|---|
| Name, email, phone | Yes | Yes | To run the stay and the account | `Flows/RequestForm.tsx`, `Account/AccountProfile.tsx` |
| Street address | Owners only: the property's | Yes | To manage the property | `Account/OwnerPropertyNew.tsx` |
| Payment details (card) | Typed in the payment provider's sheet; BOOOK gets the result, the card brand and last four digits | Yes | To pay for a stay | `Flows/cardSheet.ts` |
| Bank account | Owners only, kept encrypted, last four digits shown | Yes | To pay the owner | `Account/OwnerPayouts.tsx` |
| Purchases (stays and payments) | Yes | Yes | Receipts | `Account/AccountStay.tsx` |
| Photos | Yes: photo ID, place, problem and turnover photos the person picks | Yes | To check who is staying; to fix problems | `Account/StayParts.tsx`, `Staff/photos.ts` |
| Messages, problem reports, reviews | Yes | Yes | Support | `Account/StayParts.tsx` |
| Date of birth | Only if a member adds it for birthday points | Yes | Rewards | `Account/AccountRewards.tsx` |
| Signature drawing | Yes, when signing | Yes | The agreement | `Flows/parts.tsx` |
| Device id (the token for alerts) | Only after the person turns alerts on | Yes | Alerts | `src/push.ts` |
| Crash data | Yes: the screen and the error words, with ids taken out | No | To fix faults | `src/report.ts` |
| Voice (App Store: Audio data) | Only when the person presses Speak or Fill by voice. The recording becomes text and is deleted at once | No | To type by speaking | `index.ts`, `src/server/mobile/voice.ts` |
| Location, contacts, browsing, advertising id, health | No | | | |

Photo ID photos are deleted after the stay (setting `guest_id_purge_days`).

## Accounts for the review

Make two accounts on the site used for the review, never with real people: a guest with one signed, paid stay that is inside the check-in window, and an owner with one property and one sent statement. Use a mailbox made for the review and put its address and sign-in in the stores' own sign-in fields. Staff sign-in needs the hub and a second step: see decision 2 in `staff-signin.md`.

## Screenshots

`npm run preview:shots` in `apps/boook-native` makes the set in `store/screenshots`: iPhone 6.9 inch (1290 x 2796), iPad 13 inch (2064 x 2752) and an Android phone (1080 x 2400). They are the app's own screens with local test data, and the test place has no photos. Take them again on a phone from the first test build with a real place and its real photos before the listing goes public.
