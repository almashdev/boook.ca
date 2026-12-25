# 0148: my day, lead heat, search and files, nightly checks

- My day: each role sees what waits for them. One email each morning (`staff_digest`, 7 a.m.); each person can switch their own off.
- Lead heat from 0 to 100 with its reasons. Leads open hottest first, with a newest first link.
- One reminder for an offer still waiting for an answer, `offer_reminder_hours` before it ends. A person who picked dates and stopped (`abandoned_request_minutes`) becomes a To do for staff; no email goes to them.
- Search and files: stays, payments and guests, with a CSV download by role, up to 5,000 rows, in the audit log.
- Seven checks of stay data each night from 3 a.m. A To do opens for a problem and closes when it is fixed.
- Portal sound for new waiting work, with a mute button.
- Test: db/tests/61_staff_day.sql. Schema marker 0148.

## For staff
- **My day** lists your work. **Leads** shows who to call first and why.
- **Search and files** finds a stay, a payment or a guest.
