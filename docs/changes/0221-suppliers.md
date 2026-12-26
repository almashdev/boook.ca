# 0221 Suppliers and crews: reminders, prices side by side, a first choice, money first (almash REQ-112)

From the reference platform (REQ-1340, REQ-1360, REQ-1374, REQ-1301) through kit 0.98.0 (`steps`, `supplier-quotes`).

- **Owner steps**: a step that waits on the owner is reminded after 2, 5 and 10 days, between 9:00 and 18:00, one a day for each owner, with the reason for the step. After the last one Sales get the To do to call; before, it opened after 3 days. The alert after 3 days stays, and a step on our side keeps its To do. The To dos of a step close when it is done. In a database with steps already waiting only the days still to come count.
- **Supplier prices** (`/staff/supplier-prices`, Operations and Admins): quotes for a repair (`app.maintenance_item`), an item of the supplies (`app.stock_item`) or anything else. A PDF or a pasted email fills in the form; only a price a person confirmed is compared, in the same currency and with the same terms. Nothing is ordered or paid. The app shows the list.
- **First choice for turnovers**: `app.staff.first_crew` (one person at most, set by an Admin on the crew plan). `app.first_crew_run` gives them each open turnover of the next 14 days that has nobody, 15 minutes after it was made, with one email for all. `app.turnover.chosen_for` keeps the check-out day somebody was chosen for, so a turnover a person gave away or set to nobody is never taken back; a stay that moves to another day is asked again. A person who left, an agent and another role get none.
- **Owner's home**: earned this month, on its way (payouts waiting, held, sending or failed) and paid this year, before the To do list. On the website and in the app.
- Jobs: `first-crew` every minute; the reminders go with `owner-stages`.
- Tests: `db/tests/99_suppliers.sql`, `src/server/mobile/staff/staff.test.ts`, `tests/smoke/run.ts`.
- Rollback: put the previous site version back; it does not use the new tables and columns. The reminders are in the database and go on.
- Migration `0222` brings the guide text.
