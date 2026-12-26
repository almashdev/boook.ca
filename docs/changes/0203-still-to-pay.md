# 0203: what the guest owes (REQ-112)

- `app.account_owed`: every open amount of a guest in one list: the first payment of a signed stay, what a change or added nights left, and each damage claim sent. Only their own.
- `app.account_claim_pay`: a damage claim is paid by card. The amount is the database's, one payment is open at a time, and a paid claim closes by itself (`app.claim_paid`). A payment for a claim closed meanwhile becomes a refund To do.
- `app.d_price_change` and `app.d_price_tell`: staff change one line, add one, or change the dates. While an offer is out its next version goes out. On a signed stay the difference is a balance, or a credit (`booking.price_credit_cents`) that waits as one Finance To do and follows later changes. `app.price_change` keeps what changed, by whom, and when the guest was told.
- `app.booking_balance_cents` keeps its name and meaning. A refund that gave back money above the price no longer counts as paid (`payment.credit_cents`); a goodwill refund is still a gift.
- `app.extension_quote`: added nights carry their dates. Nights taken off give back what they cost, once, and cost the same again when put back.
- `app.offer_view` also answers for an offer that was replaced or taken back, with the way to the open one. `app.offer_ask_again` asks for a new offer in one tap. `app.payment_start` lets a stay that owes nothing go on, refuses nights that were taken or passed, and names the card forms that are out of date.
- A stay with money open is not closed by itself or by hand.
- `app.owed_cents`: what the guest is asked for. Nothing on a signed stay that cannot go ahead (days gone, nights taken) and nothing on a stay that staff took further with no full payment recorded: it may be paid another way. The list, the offer page, the stay page and the reminder emails use it. The staff pages show the balance.
- Every line of the nights knows its days and their weight (`on`, `app.night_lines`), so a night taken off is worth what it cost (`app.night_costs`), discounts in proportion. Older prices are read from their lines where that is certain. Where it is not, the average goes off and Finance gets a To do to check it. Accepted extensions from before get their dates.
- `refund_ask.credit_cents`: the part of an ask that is money above the price. An ask only goes down. An approval names the amount, and is refused when it changed. The Admin who lowered the price counts as the one who asked (`app.refund_own`). A gift never uses up a later price cut.
- Commission and points take off only the part of a refund that is not already in the lower price.
- A guest cancels with a credit open: one refund To do with the rule and the credit (`app.cancel_quote`). The rule counts on what was paid without the credit, and never gives more than is held.
- A refund the card processor refuses comes back as a credit only as far as the stay is still paid above its price. A waiting ask follows down after every change of the total and after every refund that is saved.
- One order of locks: the stay first, then its offer, ask, claim or payment (`payment_event`, `offer_sign`, `d_sign_paper`, `d_offer_withdraw`, `d_stay_ask`, `account_ask_accept`, `d_claim_settle`, `account_claim_pay`).
- A deposit hold (0198) is never owed and never counts as paid: only payments of the kind `stay` and the credit part of refunds are counted.

First day after the release: signed stays that were never paid and are over leave the guest's list and get no reminder. Checked-out stays with an open balance stay open until Finance records or collects it.

Backward compatible: the site before this one works on this schema. The new columns have defaults, and new keys in answers are extra.

`0204_learn_content` loads the words of the guides that changed with it.

Test: db/tests/76_still_to_pay.sql, db/upgrade/before-0203.sql with after.sql, src/lib/owed.test.ts, tests/smoke/run.ts (still to pay). Schema marker 0204.
