# A signature in the app keeps every stroke (REQ-112, almash REQ-135)

- `@almash/kit` 0.98.1 to 0.99.0 on the site and in the app.
- On an iPhone a stroke up or down in the signature box scrolled the page and was cut off, and from iOS 26 a sideways stroke went back and closed the page. The page now stands still from the first touch until the finger lifts, and only the Back button or a swipe from the edge goes back.
- Boook's two signature pages use one box, `SignaturePad` in `apps/boook-native/src/screens/Flows/parts.tsx`: offers and agreements.
- The scratch card, the card pack and the calculator's sliders are dragged sideways, so they no longer go back either (`src/nav/stays-open.ts`).
- Check on the Simulator: `testSign` in `apps/boook-native/scripts/sim/hands/Hands.swift` draws down, up and sideways on the owner's agreement, and fails when the page moves, closes or stays stuck.
- No migration.
