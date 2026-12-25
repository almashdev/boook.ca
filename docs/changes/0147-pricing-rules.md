# 0147: pricing rules and suggestions

- Price rules for a place or for all: season or named dates, weekend nights, longer stay, last minute, far ahead, short gap between stays, and a lowest and highest price. Exact to the cent, in the database.
- One switch, `pricing_rules_on`, starts off. An offer already sent keeps its price.
- Suggestions from the bookings: staff press Apply. Nothing changes by itself.
- Screen: `/staff/pricing`, and the same in the phone app.
- Test: db/tests/60_pricing_rules.sql. Schema marker 0147.

## For staff
- **Pricing** shows what each night costs and why. The rules count only after an Admin switches them on.
