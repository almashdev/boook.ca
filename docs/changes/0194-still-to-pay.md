# 0194: what the guest owes (REQ-112)

- `app.account_owed`: every open amount of a guest in one list: the first payment of a signed stay, what a change or added nights left, and each damage claim sent. Only their own.
- `app.account_claim_pay`: a damage claim is paid by card. The amount is the database's, one payment is open at a time, and a paid claim closes by itself (`app.claim_paid`). A payment for a claim closed meanwhile becomes a refund To do.
- `app.d_price_change` and `app.d_price_tell`: staff change one line, add one, or change the dates. While an offer is out its next version goes out. On a signed stay the difference is a balance, or a credit (`booking.price_credit_cents`) that waits as one Finance To do and follows later changes. `app.price_change` keeps what changed, by whom, and when the guest was told.
- `app.booking_balance_cents` keeps its name and meaning. A refund that gave back money above the price no longer counts as paid (`payment.credit_cents`); a goodwill refund is still a gift.
- `app.extension_quote`: added nights carry their dates. Nights taken off give back what they cost, once, and cost the same again when put back.
- `app.offer_view` also answers for an offer that was replaced or taken back, with the way to the open one. `app.offer_ask_again` asks for a new offer in one tap. `app.payment_start` lets a stay that owes nothing go on, refuses nights that were taken or passed, and names the card forms that are out of date.
- A stay with money open is not closed by itself or by hand.

Backward compatible: the site before this one works on this schema. The new columns have defaults, and new keys in answers are extra.

`0195_learn_content` loads the words of the guides that changed with it.

Test: db/tests/76_still_to_pay.sql, src/lib/owed.test.ts, tests/smoke/run.ts (still to pay). Schema marker 0195.
