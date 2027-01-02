# 0279: a long stay paid in parts

- Staff split the price of a stay of 28 nights or more (setting `pay_plan_min_nights`) into 2 to 12 equal parts. The first confirms the stay, the next are due one a month. A part can get another day.
- The offer page, the account, the staff pages and the app show the parts and ask for the part that is next. The agreement lists them.
- A change of the price changes the last part. What came in fills the parts in order, to the cent.
- A late part is a To do for Guest support. Reminders to the guest are OFF (setting `pay_plan_reminders`). Payments lists who would get one.
- The app shows the e-Transfer steps with "I sent the e-Transfer", as the site does.
- The owner gets the stay on a statement once the guest paid every part; until then the statement names it as waiting (0288). Extra nights while parts are open are in the last part.
- Test: db/tests/99_zzzzzzz_pay_in_parts.sql, src/lib/pay-plan.test.ts

REQ-150. Requested by the owner.
