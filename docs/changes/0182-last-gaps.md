# 0182: the last gaps in stays and money (REQ-120, REQ-116, REQ-078)

- A yes to a guest's change ends after `stay_asks.approve_hours` (48, Settings, Stays). The minute job closes it and tells the guest; accepting later is refused. The day and time show in the message, on the stay page, in the app and to staff.
- A stay that grows past the length of a short-stay tax gives Finance a To do with the amount charged before. No money moves by itself: the City's page does not say what happens to tax already charged.
- The Finance refund limit counts everything refunded on the stay, not each refund alone.
- `app.capture` says `by_email` when the address is known under another name. Then the links to the offer and the request go only to that inbox, never to the screen.
- The management agreement `mgmt-2026-12` says what the page asks for: a typed name and a drawn signature. Signed ones keep their words.
- To dos about the site itself are for Admins (kit 0.70.4, `app.todo_seen`).
- Buttons: a role no longer sees a button that the database refuses for it (20 actions, such as Start the turnover for Guest support). One list for the site and the app, `src/server/mobile/staff/actions.ts`; the smoke run compares it with `need_role` in the database.
- Without the database: the stop links in emails only ask when they are opened (mail scanners open every link); the button, or the mail app's own one-click, does it.

Migration: db/migrations/0182_last_gaps.sql. Test: db/tests/74_last_gaps.sql, tests/smoke/run.ts. Rollback: the older site keeps working on this schema.
