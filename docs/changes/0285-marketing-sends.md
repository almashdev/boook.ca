# 0285: email campaigns and new places

Sales and Admins write a campaign, a newsletter or a win-back email on **Email campaigns**, see the exact email and the count, and an Admin approves each one (REQ-150). A weekly email tells past guests and subscribers about new places. Both are off.

- Settings: `marketing_sends` (off; 200 a day, 7 days between two marketing emails to one person, quiet after 90 days) and `new_places_digest` (off; Thursday from 10:00).
- Only people whose last recorded word is yes (`app.marketing_people`). Checked again for each person right before the email is made. Needs our mailing address and the STOP list, sends from 9:00 to 19:00, with a one-click link to unsubscribe.
- Switched off, on either page, also stops what waits in the outbox (trigger `setting_sends_off`).
- The approval carries the version and the count the Admin saw; if either changed, he looks again. An agent cannot approve.
- Tables `campaign`, `campaign_send`, `listing_new`. Places live today are not new.
- Patched: `app.door`, `app.account_delete`.
- Test: `db/tests/99_zzzzzzz_marketing_sends.sql`
