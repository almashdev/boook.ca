# 0174: widgets, the Lock Screen and Dynamic Island card, and the notification map (REQ-120)

- Uses the shared kit part `glance` (kit 0.68).
- **Widget.** Home Screen and Lock Screen on iPhone, Home Screen on Android. A guest sees the next stay and what it needs (offer, payment, photo ID). An owner sees the next arrival or departure at their places and what waits. Crew see the next turnover. Other staff see the counts of My day.
- **Card.** One card on the Lock Screen and in the Dynamic Island. Guest: "Check-in from" on the check-in day until checked in, "Check-out by" with a clock on the check-out day. Crew: the turnover in progress with its timer. It starts 7 hours before the time and not before 08:00 (2 hours before an earlier time), because iOS takes a card away after 8 hours. A card swiped away does not come back.
- **No card** for owners (nothing of theirs is in progress), for other staff, or for a chauffeur on the way: the database keeps no such state.
- **A sign-in that ends.** Signed out, run out or ended by the hub: on the next minute the phone belongs to nobody and its card is taken away, even when the app is not opened again (`app.glance_look`).
- **What it may say.** Fixed phrases with a reference, a time or a count (`src/features/mobile/glance-view.ts`). Names, places, addresses, phone numbers and money are refused.
- **Icon menu.** Hold the icon: up to four pages for the person's role.
- **Alerts.** A tap opens the page on both phones (kit `useAlertTaps` in place of the app's own code). An alert also renews the widget while the app is closed.
- **Notification map.** `docs/notifications/map.json`: who, channels, phone surfaces and the page a tap opens for every event. `npm run check:notifications` runs in the full check and in CI.
- **App.** Version 1.1.0. An alert that starts the app behind the Lock Screen waits for the front before asking for Face ID.

Not proven here: how the widget and card look on a phone, and a card started by a real push. They need a Simulator or an iPhone, and the Firebase keys.

Migration: db/migrations/0174_glance.sql. Test: db/tests/72_glance.sql, src/features/mobile/glance-view.test.ts, apps/boook-native/src/glance.test.ts, `npm run check:notifications`. Schema marker 0174. Rollback: the older site keeps working on this schema.

## For guests
- Phone app: add the BOOOK widget to your Home Screen or Lock Screen to see your next stay.
- Phone app: a card shows the time on your check-in and check-out days.

## For property owners
- Phone app: the widget shows the next arrival or departure at your places and what waits for you.

## For staff
- Phone app: the widget counts what waits in **My day**. Crew see the next turnover and a timer while they work.
- Phone app: hold the icon for the pages of your role.
