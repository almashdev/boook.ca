# Change record: a typed discount is checked (0223, REQ-135, 2026-12-26)

Before: a discount typed on an offer was cut to the price of the nights and sent. 5000 typed for 50 sent the guest an offer of $0.00 at once.

Now:
- A discount above the price of the nights is refused for everyone.
- Above 30 percent of the nights (Admin, Settings, Money) an Admin sends the offer. The discounts already on the offer count too.
- Prize codes, rewards and holiday codes work as before.

Tests: `db/tests/99_discount_limit.sql`.
