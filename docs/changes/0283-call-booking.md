# 0283: owners and partners pick a time for a call (REQ-150)

- Settings `call_booking` (off: how long, how soon, how far ahead, how many at once, the reminder) and `call_hours` (Monday to Friday, 10:00 to 17:00, Toronto time).
- While it is on, the answer of the owner and partner forms carries a private link (`/call/<token>`), and so does the email that we have the application. Staff can send it from the lead (`staff_do:lead_meeting`). The page never shows an email address, and only the last four digits of the phone number.
- A time is given once: `call_book` takes a lock and reads the open times again. Moving a call opens the old time. One To do on the day, the lead's claim does not end before the call, and the person who has the lead gets an alert when it is booked, moved or cancelled, and 15 minutes before.
- Emails `call_link`, `call_booked`, `call_reminder`, `call_cancelled`: transactional, once for each time (`call_mails`, `call_mail_done`, tick job `call-mails`). A lead marked as spam gets none. The link button pressed twice within 2 minutes sends one email. Two leads merged into one keep the booked call.
- Patched: `door`, `s_lead`, `lead_follow_rules`, `lead_outcome`, `account_delete`, `capture`.
- Undo: switch `call_booking` off: no link is made and no time can be booked; calls that are booked still show and still get their emails.
