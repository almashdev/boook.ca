# Change record: the card page takes the payment again (REQ-1309, REQ-112, 2026-12-25)

No migration.

Before: a card form lasts about 50 minutes. A guest who opened the card page later, without having paid, read "This payment is done" on the site and in the phone app.

Now:
- "Done" is said only when the payment went through. It is recorded at that moment too, once, when the bank's own message has not arrived.
- Each time a stay's card page opens, the database is asked what is owed. A stay that is cancelled, paid another way or changed closes its old payment, also while the card form still works, and never takes its money.
- A form that is over is closed before a new one is made. When the old one was paid meanwhile, that is the answer.
- While the bank is still working on a payment there is no form: the page says that it is being checked and not to pay again.
- A tip whose form is over starts again from the stay, where the database says if a tip can still be left. So a second tip is never taken from an old page.
- Each read of a payment is really sent to the card provider: while a page is drawn the framework repeats an earlier answer, and a payment closed a moment ago would still look open.
- The card button: a page open for more than ten minutes, a form that did not load, or a payment not confirmed yet says so, and the button loads the page again. Staff get one alert and one To do a stay when the form did not load for a guest.
- Installed phone apps keep working: they get a plain message in place of a wrong "done".

Later: the shared kit's own card button also notices a card window that opens but stays empty. It is not in a kit release yet; `src/lib/card-form.ts` goes when this site installs that release.

Rules: `src/lib/card-open.ts`, `src/lib/card-form.ts`, `src/server/card-page.ts` (one path for the site and the phone app). Tests: `src/lib/card-open.test.ts`, `src/lib/card-form.test.ts`, the card page steps of `tests/smoke/run.ts`.
