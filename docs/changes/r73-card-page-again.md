# Change record: the card page takes the payment again (REQ-112, 2026-12-25)

No migration.

Before: a card form lasts about 50 minutes. A guest who opened the card page later, without having paid, read "This payment is done" on the site and in the phone app.

Now:
- "Done" is said only when the payment went through.
- A form that is over is closed and a new one is made under the same payment. The old one is closed first, so two can never both be paid. When the old one was paid meanwhile, that is the answer.
- While the bank is still working on a payment there is no form: the page says that it is being checked and not to pay again.
- A stay asks the database again what is owed before a new form is made. A stay that was paid another way goes to its offer.
- Each read of a payment is really sent to the card provider (the kit does it): while a page is drawn the framework repeats an earlier answer, and a payment closed a moment ago would still look open.
- A card window that stays empty, or that is too old, says so with one button that loads the form again. Staff get one alert and one To do a payment (`app.card_payment_refused`; until the database has it, only the server log).
- Installed phone apps keep working: they get a plain message in place of a wrong "done".

Rule: `src/lib/card-open.ts` (one path for the site and the phone app, `src/server/card-page.ts`). Test: `src/lib/card-open.test.ts`.
