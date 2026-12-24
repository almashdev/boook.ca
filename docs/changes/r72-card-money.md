# 0102: card money follows the processor that took it, and an open balance is reminded

- A stay paid on Airwallex never got its damage deposit hold: the due list asked for provider "stripe" or "fake" only. Now one rule (`app.card_provider`) names every card processor, and the hold is placed on the processor and the saved card that paid.
- A stay where no hold can be placed (paid by e-Transfer, no card kept, hold refused) gives Guest support one To do and one alert before check-in. A refused hold is tried again after six hours, up to `deposit_hold_tries`.
- A hold is renewed before it lapses (it was marked lapsed before the renewal could run) and is placed again for a guest who is still in.
- A card refund is sent through the processor that took the payment and stays "pending" until it answers; it was marked sent without being sent. A refund the processor turns down later comes back to the books with a To do for Finance.
- Airwallex disputes and failed refunds are read from its webhook; other brands on the same account are ignored.
- `balance_overdue`: a stay with money left to pay gets reminder emails on the hours in the setting `balance_reminders`, then one To do. It stops when paid or cancelled, and starts again from its own start after a change.
- Backward compatible: added settings and functions, patched functions; the previous image runs on this schema.
- Test: db/tests/59_card_money.sql, src/lib/card-money.test.ts. Schema marker 0102.

## For staff
- "No deposit hold on this stay" means no card can be held. Ask the guest for a card before check-in, or have Finance waive it.
- "Balance open" comes after the reminders. Call the guest or cancel by the agreement.
