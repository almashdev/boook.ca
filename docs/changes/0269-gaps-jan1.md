# 0269: more nights approve themselves, and words that are true (REQ-150)

- **More nights.** `account_ask` says yes at once when `stay_ask_auto` allows it: every night is free and no other request or offer wants one, every outside calendar reads, nobody on the team said no to more nights on this stay, the stay is signed and nothing is open on it. The price is the same `extension_quote` as before. The guest gets the amount and the pay button; nothing is charged by itself. Staff get one alert, and a To do only when the guest wrote a note. Anything else waits for a person. Setting: `stay_asks.auto`. Accepting at the same second as another booking: one wins, the other reads why.
- **A calendar that cannot be read.** After `feed_fail_tries` (3) failed tries in a row, `calendar_unread` is true: instant booking of that place becomes a request until it reads again. Offers and stays already made stay as they are.
- **Late check-out fee.** The email says the fee is proposed, until when to answer, and names the deposit hold only when one is held. One email and one To do, not two of each.
- **Times beside dates.** `offer_view`, `quote_public`, `account_stay`, `capture` and `d_booking_status` also give the check-in and check-out times.
- **Account safety.** A sign-in from a device we have not seen sends `security_new_sign_in`. It needs an earlier sign-in with a known device, so nobody gets one for their first sign-in or for sessions from before this change. `account_end_others` signs out every other device. A changed sign-in email is told to both addresses. A saved payout account is told with its last four digits.
- **Preview of an offer.** `d_offer_preview` runs the real send and takes every change back, so the price and the refusals are the same.

Safe with the image before it: new columns may be empty, and `account_link_use` keeps its first two arguments.

- Test: `db/tests/99_zzzzz_gaps_jan1.sql`
