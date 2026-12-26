# 0240: a stay that is over keeps nothing open (REQ-135)

- **Extra nights.** A guest accepted extra nights, did not pay, and left before them: they still owed the nights, with an open pay link and reminders for two weeks. Now check-out (by staff or by the guest) takes such nights off, the same way as "Not paid: take the change back". The guest and the owner are told. Nights that were used, or paid, stay. A payment that was on its way becomes a To do for Finance.
- **Asks.** A request for a change that nobody answered closes, with its To do, when the stay ends or is cancelled. Stays that are over already: only their open asks are closed, nobody is written to.
- **Late email.** Mail that was tried and is not out counts as waiting. Its next try moves the time the check looked at, so it was missed.
- **Today.** Every role saw everybody's To dos. Now: its own, what has no role, and what is assigned to the person. Admins and the owner see everything. Tasks is unchanged.
- **Done.** The button was always refused on a stay request or a new lead. It is gone there, and the line says what closes it.

Found by pressing each button of each staff role once on a test copy (269 buttons in 4 roles).

New functions: `app.stay_ask_take_back`, `app.stay_asks_end`, `app.todo_waits_for`. Code new here, the rule is ported (carmacars REQ-1454).

Rollback: the previous image works with this schema.

Test: `db/tests/78_stay_over.sql`
