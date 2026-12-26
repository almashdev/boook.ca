# Change record: every way to make the nights cheaper follows one limit (0225, REQ-135, 2026-12-26)

0223 checked the discount field and a discount line. These ways were still open:

- A lower amount typed on the nights line of an open offer (3 for 300).
- A price change on a stay that is signed and not paid. A price of zero confirmed the stay at once.
- The discount on extra nights. It was cut to the price, so 5000 for 50 gave the nights for free at once.

Now the nights are compared with their usual price for those days. When a change makes them cheaper and the whole cut is above `offer_discount_max_pct` (30), an Admin does it. Reward money the company pays is not counted. An added charge gives no more room, taking a charge or a discount off is never refused, and a higher price needs nobody. A paid stay is as before: the credit waits for Finance.

A typed "1,200" is read as 1200. Words, and "12,50", are refused with "Type the amount in dollars, for example 1200.50."

`0226_learn_content.sql` only publishes the guide.

Tests: `db/tests/99_price_guard.sql`.
