# 0224: easier on a phone (REQ-112, almash REQ-135)

Found by walking the guest path and a turnover by hand on a phone. `0224_learn_content.sql` only publishes the guide.

- A page stays in place after a tick or a form (`KeepPlace`, kit 0.99.3), in the portal and on the site.
- An offer that is signed and not paid has Pay on top, on the website and in the app.
- The prize game never opens over a stay, an offer, a payment, a claim or an owner's page (`gameStaysAway`).
- A stay page with an open time request was drawn twice, because a form stood inside a paragraph.
- Sign-in: "type the address again" after a mistyped address, on both.
- "Stay longer" is gone after the guest left, on both.
- Staff, on both: Guest has checked in shows from the day before (the database refuses it earlier, `0020_r2_stays.sql`), an open problem stands first on the stay, and Confirm the dates is a plain button, because it skips the payment.
- The WhatsApp and chat buttons step aside on a phone while somebody fills in a form. They covered the prices of a request.
- A lead's outcome starts empty, so Save never writes a call that did not happen. The owner in the list is the present one.
- A new request has one Cancel. The owner's name stands on the agreement. A draft property shows what is left to fill in before its calendar.
- The Speak button's own CSS is gone: the kit places it (0.99.1).
